const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
require('dotenv').config();

const database = require('./database');
const kafkaService = require('./kafka');
const gameManager = require('./gameManager');

// JWT Secret handling
const JWT_SECRET = process.env.JWT_SECRET || 'connect-four-dev-secret-key-12345';
if (!process.env.JWT_SECRET) {
    console.warn('\n⚠️  WARNING: JWT_SECRET environment variable is not set!');
    console.warn('⚠️  Using default developer key. THIS IS NOT SECURE FOR PRODUCTION.\n');
}

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Store active WebSocket connections
const activeConnections = new Map(); // username -> ws

// REST API Routes

// Register
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, password } = req.body;

        console.log(`📝 Registration attempt for username: "${username}"`);

        if (!username || !password) {
            console.log('❌ Missing username or password');
            return res.status(400).json({ error: 'Username and password required' });
        }

        if (username.length < 3 || password.length < 6) {
            console.log(`❌ Validation failed - username length: ${username.length}, password length: ${password.length}`);
            return res.status(400).json({
                error: 'Username must be at least 3 characters and password at least 6 characters'
            });
        }

        console.log(`🔐 Hashing password for "${username}"...`);
        const passwordHash = await bcrypt.hash(password, 10);
        console.log(`✅ Password hashed: ${passwordHash.substring(0, 20)}...`);

        const user = await database.createUser(username, passwordHash);
        console.log(`✅ User "${username}" created with ID: ${user.id}`);

        const token = jwt.sign(
            { userId: user.id, username: user.username },
            JWT_SECRET,
            { expiresIn: '30d' }
        );

        res.json({
            success: true,
            token,
            user: { id: user.id, username: user.username }
        });
    } catch (error) {
        console.error('❌ Registration error:', error.message);
        res.status(400).json({ error: error.message });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        console.log(`🔐 Login attempt for username: "${username}"`);

        if (!username || !password) {
            console.log('❌ Missing username or password');
            return res.status(400).json({ error: 'Username and password required' });
        }

        const user = await database.getUserByUsername(username);
        if (!user) {
            console.log(`❌ User "${username}" not found in database`);
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        console.log(`✅ User "${username}" found (ID: ${user.id})`);
        console.log(`🔑 Stored hash: ${user.password_hash.substring(0, 20)}...`);

        const validPassword = await bcrypt.compare(password, user.password_hash);
        console.log(`🔓 Password validation result: ${validPassword}`);

        if (!validPassword) {
            console.log(`❌ Invalid password for user "${username}"`);
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { userId: user.id, username: user.username },
            JWT_SECRET,
            { expiresIn: '30d' }
        );

        console.log(`✅ Login successful for "${username}"`);

        res.json({
            success: true,
            token,
            user: { id: user.id, username: user.username }
        });
    } catch (error) {
        console.error('❌ Login error:', error.message);
        res.status(500).json({ error: 'Login failed: ' + error.message });
    }
});

// Get leaderboard
app.get('/api/leaderboard', async (req, res) => {
    try {
        const leaderboard = await database.getLeaderboard(10);
        res.json({ success: true, leaderboard });
    } catch (error) {
        console.error('Leaderboard error:', error);
        res.status(500).json({ error: 'Failed to fetch leaderboard' });
    }
});

// Get user stats
app.get('/api/stats/:username', async (req, res) => {
    try {
        const user = await database.getUserByUsername(req.params.username);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const stats = await database.getUserStats(user.id);
        res.json({ success: true, stats });
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

// Get analytics
app.get('/api/analytics', (req, res) => {
    try {
        const analytics = kafkaService.getAnalytics();
        res.json({ success: true, analytics });
    } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ error: 'Failed to fetch analytics' });
    }
});

// WebSocket connection handling
wss.on('connection', (ws) => {
    console.log('🔌 New WebSocket connection');

    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);

            switch (data.type) {
                case 'AUTH':
                    handleAuth(ws, data);
                    break;

                case 'JOIN_QUEUE':
                    handleJoinQueue(ws, data);
                    break;

                case 'MAKE_MOVE':
                    handleMove(ws, data);
                    break;

                case 'RECONNECT':
                    handleReconnect(ws, data);
                    break;

                case 'FORFEIT_GAME':
                    handleForfeit(ws, data);
                    break;

                case 'CANCEL_RECONNECT':
                    handleCancelReconnect(ws, data);
                    break;

                case 'ACCEPT_INVITE':
                    handleAcceptInvite(ws, data);
                    break;

                case 'SET_START_ORDER':
                    handleSetStartOrder(ws, data);
                    break;

                case 'REQUEST_START_ORDER_DECISION':
                    handleRequestStartDecision(ws, data);
                    break;

                default:
                    ws.send(JSON.stringify({ type: 'ERROR', error: 'Unknown message type' }));
            }
        } catch (error) {
            console.error('WebSocket message error:', error);
            ws.send(JSON.stringify({ type: 'ERROR', error: 'Invalid message format' }));
        }
    });

    ws.on('close', () => {
        // Find and handle disconnection
        for (const [username, connection] of activeConnections.entries()) {
            if (connection === ws) {
                console.log(`🔌 ${username} disconnected`);
                gameManager.handleDisconnect(username);
                activeConnections.delete(username);
                broadcastActiveUsers();
                break;
            }
        }
    });
});

function handleAuth(ws, data) {
    try {
        const decoded = jwt.verify(data.token, JWT_SECRET);
        ws.username = decoded.username;
        ws.userId = decoded.userId;
        activeConnections.set(decoded.username, ws);

        // Check if user has an active game to reconnect to
        const gameId = gameManager.playerGames.get(decoded.username);
        if (gameId) {
            const game = gameManager.getGame(gameId);
            if (game && game.status === 'active') {
                const opponent = game.player1.username === decoded.username ? game.player2.username : game.player1.username;
                ws.send(JSON.stringify({
                    type: 'RECONNECT_AVAILABLE',
                    gameId,
                    opponent
                }));
            }
        }

        ws.send(JSON.stringify({
            type: 'AUTH_SUCCESS',
            username: decoded.username
        }));

        broadcastActiveUsers();
    } catch (error) {
        ws.send(JSON.stringify({
            type: 'AUTH_ERROR',
            error: 'Invalid token'
        }));
    }
}

function broadcastActiveUsers() {
    const count = activeConnections.size;
    const message = JSON.stringify({
        type: 'ACTIVE_USERS',
        count: count
    });
    for (const ws of activeConnections.values()) {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(message);
        }
    }
}

function handleJoinQueue(ws, data) {
    if (!ws.username) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
        return;
    }

    const startPreference = data.startPreference || 'user';
    const isAlone = activeConnections.size <= 1;

    console.log(`🎯 JOIN_QUEUE from ${ws.username}:`);
    console.log(`   - Start preference: "${startPreference}"`);
    console.log(`   - Active connections: ${activeConnections.size}`);
    console.log(`   - Is alone: ${isAlone}`);

    const result = gameManager.addToQueue(ws.username, ws.userId, ws, startPreference, isAlone);

    console.log(`   - Result type: ${result.type}`);

    if (result.type === 'GAME_STARTED') {
        const game = gameManager.getGame(result.gameId);
        console.log(`✅ Game started - sending GAME_STARTED to ${ws.username}`);
        console.log(`   - Game ID: ${result.gameId}`);
        console.log(`   - Is bot game: ${game.isBot}`);
        console.log(`   - Current turn: ${game.currentTurn}`);

        ws.send(JSON.stringify({
            type: 'GAME_STARTED',
            gameId: result.gameId,
            playerNumber: game.player1.username === ws.username ? 1 : 2,
            opponent: game.player1.username === ws.username ? game.player2.username : game.player1.username,
            currentTurn: game.currentTurn,
            isBot: game.isBot
        }));
    } else if (result.type === 'WAITING_FOR_OPPONENT') {
        ws.send(JSON.stringify({
            type: 'WAITING_FOR_OPPONENT',
            message: 'Sending invite to online players...'
        }));

        // Broadcast invite to all other active users
        const inviteMessage = JSON.stringify({
            type: 'INVITE_RECEIVED',
            inviter: ws.username
        });

        for (const [username, recipientWs] of activeConnections.entries()) {
            if (username !== ws.username && recipientWs.readyState === WebSocket.OPEN) {
                recipientWs.send(inviteMessage);
            }
        }
    } else if (result.type === 'ALREADY_WAITING') {
        ws.send(JSON.stringify({
            type: 'WAITING_FOR_OPPONENT',
            message: 'Already in queue, still searching...'
        }));
    } else if (result.type === 'ALREADY_IN_GAME') {
        const game = gameManager.getGame(result.gameId);
        const opponent = game.player1.username === ws.username ? game.player2.username : game.player1.username;
        ws.send(JSON.stringify({
            type: 'RECONNECT_AVAILABLE',
            gameId: result.gameId,
            opponent
        }));
    }
}

function handleAcceptInvite(ws, data) {
    const inviterUsername = data.inviter;
    const inviterWs = activeConnections.get(inviterUsername);

    if (!inviterWs) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Inviter is no longer online' }));
        return;
    }

    // Try to start game via gameManager's addToQueue logic which handles matching
    const inviterIndex = gameManager.waitingPlayers.findIndex(p => p.username === inviterUsername);
    if (inviterIndex === -1) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Invitation expired or already accepted' }));
        return;
    }

    const inviter = gameManager.waitingPlayers.splice(inviterIndex, 1)[0];
    const player = { username: ws.username, userId: ws.userId, ws: ws };

    // createGame now sends MATCH_ESTABLISHED instead of GAME_STARTED for human games
    gameManager.createGame(inviter, player);
}

function handleSetStartOrder(ws, data) {
    const { gameId, firstPlayer } = data;
    gameManager.startMatch(gameId, firstPlayer);
}

function handleRequestStartDecision(ws, data) {
    const { gameId } = data;
    gameManager.requestStartDecision(gameId, ws.username);
}

function handleMove(ws, data) {
    if (!ws.username) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
        return;
    }

    const result = gameManager.makeMove(data.gameId, ws.username, data.column);

    if (!result.success) {
        ws.send(JSON.stringify({
            type: 'MOVE_ERROR',
            error: result.error
        }));
    }
}

function handleReconnect(ws, data) {
    if (!ws.username) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Not authenticated' }));
        return;
    }

    const gameState = gameManager.handleReconnect(ws.username, ws);

    if (gameState) {
        ws.send(JSON.stringify({
            type: 'RECONNECTED',
            ...gameState
        }));
    } else {
        ws.send(JSON.stringify({
            type: 'RECONNECT_FAILED',
            error: 'No game to reconnect to'
        }));
    }
}

function handleForfeit(ws, data) {
    if (!ws.username || !data.gameId) return;
    gameManager.forfeitGame(data.gameId, ws.username);
}

function handleCancelReconnect(ws, data) {
    if (!ws.username || !data.gameId) return;
    // Forfeit the game if they choose NOT to reconnect
    gameManager.forfeitGame(data.gameId, ws.username);
}

// Serve frontend
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// Initialize and start server
async function startServer() {
    const port = process.env.PORT || 3000;

    try {
        console.log('🚀 Starting Connect Four server...');
        console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);

        // Initialize Database
        await database.initializeDatabase();

        // Initialize Kafka
        await kafkaService.initialize();

        // Start server
        server.listen(port, '0.0.0.0', () => {
            console.log('\n╔════════════════════════════════════════════════════════╗');
            console.log('║                                                        ║');
            console.log('║   🎮 CONNECT FOUR BY VASANTH SERVER STARTED 🎮         ║');
            console.log('║                                                        ║');
            console.log('╚════════════════════════════════════════════════════════╝\n');
            console.log(`🌐 Server running at: http://localhost:${port}`);
            console.log(`🔌 WebSocket ready for connections`);
            console.log(`📊 Analytics: ${kafkaService.isEnabled ? 'Kafka enabled' : 'Mock mode'}`);
            if (process.env.DATABASE_URL) console.log('🗄️  Database: Using DATABASE_URL');
            console.log('Press Ctrl+C to stop the server\n');
        });

    } catch (error) {
        console.error('❌ Failed to initialize app:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n\n🛑 Shutting down gracefully...');
    await kafkaService.disconnect();
    process.exit(0);
});

module.exports = { app, server, startServer };

// Start the server if this file is run directly
if (require.main === module) {
    startServer();
}
