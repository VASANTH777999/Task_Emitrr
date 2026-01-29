const { v4: uuidv4 } = require('uuid');
const ConnectFourBot = require('./bot');
const kafkaService = require('./kafka');
const database = require('./database');

class GameManager {
    constructor() {
        this.games = new Map(); // gameId -> game state
        this.waitingPlayers = []; // Queue of players waiting for match
        this.playerGames = new Map(); // username -> gameId
        this.disconnectedPlayers = new Map(); // username -> {gameId, timeout}
    }

    // Add player to matchmaking queue
    addToQueue(username, userId, ws, startPreference = 'user', isAlone = false) {
        // Check if player is already in a game
        if (this.playerGames.has(username)) {
            const existingGameId = this.playerGames.get(username);
            const game = this.games.get(existingGameId);
            if (game && game.status === 'active') {
                return { type: 'ALREADY_IN_GAME', gameId: existingGameId };
            }
        }

        // Check if already waiting
        const existingIndex = this.waitingPlayers.findIndex(p => p.username === username);
        if (existingIndex !== -1) {
            this.waitingPlayers[existingIndex].ws = ws;
            this.waitingPlayers[existingIndex].startPreference = startPreference;
            return { type: 'ALREADY_WAITING' };
        }

        // Try to match with waiting player
        if (this.waitingPlayers.length > 0) {
            const opponent = this.waitingPlayers.shift();
            const gameId = this.createGame(opponent, { username, userId, ws });
            return { type: 'GAME_STARTED', gameId };
        }

        // If no one else is online, we might want to start bot game immediately
        if (isAlone) {
            console.log(`🤖 Creating bot game immediately (user is alone)`);
            console.log(`   - Start preference received: "${startPreference}"`);
            const gameId = this.createBotGame({ username, userId, ws }, startPreference);
            console.log(`   - Bot game created with ID: ${gameId}`);
            return { type: 'GAME_STARTED', gameId, isBot: true };
        }

        // Add to queue and start timeout for bot match
        this.waitingPlayers.push({ username, userId, ws, joinedAt: Date.now(), startPreference });

        setTimeout(() => {
            const playerIndex = this.waitingPlayers.findIndex(p => p.username === username);
            if (playerIndex !== -1) {
                const player = this.waitingPlayers.splice(playerIndex, 1)[0];
                this.createBotGame(player, player.startPreference);
            }
        }, parseInt(process.env.MATCHMAKING_TIMEOUT) || 30000);

        return { type: 'WAITING_FOR_OPPONENT' };
    }

    // Create a new game between two players
    createGame(player1, player2) {
        const gameId = uuidv4();
        const game = {
            id: gameId,
            player1: { username: player1.username, userId: player1.userId, ws: player1.ws, playerNumber: 1, isInviter: true },
            player2: { username: player2.username, userId: player2.userId, ws: player2.ws, playerNumber: 2, isInviter: false },
            board: Array(42).fill(0), // 7x6 grid
            currentTurn: 0, // 0 means not decided yet
            status: 'pending_start',
            isBot: false,
            startedAt: Date.now(),
            moves: []
        };

        this.games.set(gameId, game);
        this.playerGames.set(player1.username, gameId);
        this.playerGames.set(player2.username, gameId);

        // Notify inviter to pick start order
        this.sendToPlayer(player1.ws, {
            type: 'MATCH_ESTABLISHED',
            gameId,
            opponent: player2.username,
            role: 'host'
        });

        // Notify opponent to wait
        this.sendToPlayer(player2.ws, {
            type: 'MATCH_ESTABLISHED',
            gameId,
            opponent: player1.username,
            role: 'guest'
        });

        // Publish analytics event
        kafkaService.publishEvent('GAME_ESTABLISHED', {
            gameId,
            player1: player1.username,
            player2: player2.username,
            isBot: false
        });

        console.log(`🎮 Game ${gameId} established: ${player1.username} vs ${player2.username}. Waiting for start order.`);
        return gameId;
    }

    // Create a game with bot
    createBotGame(player, startPreference = 'user') {
        console.log(`\n🤖 ========== CREATING BOT GAME ==========`);
        console.log(`   Player: ${player.username}`);
        console.log(`   Start preference: "${startPreference}"`);

        const gameId = uuidv4();
        const userStarts = startPreference === 'user';

        console.log(`   User starts: ${userStarts}`);
        console.log(`   Bot starts: ${!userStarts}`);

        const botPlayerNumber = userStarts ? 2 : 1;
        console.log(`   Bot will be Player ${botPlayerNumber}`);
        console.log(`   User will be Player ${userStarts ? 1 : 2}`);

        const game = {
            id: gameId,
            player1: userStarts ?
                { username: player.username, userId: player.userId, ws: player.ws, playerNumber: 1 } :
                { username: 'Bot', userId: null, ws: null, playerNumber: 1 },
            player2: userStarts ?
                { username: 'Bot', userId: null, ws: null, playerNumber: 2 } :
                { username: player.username, userId: player.userId, ws: player.ws, playerNumber: 2 },
            board: Array(42).fill(0),
            currentTurn: 1,
            status: 'active',
            isBot: true,
            bot: new ConnectFourBot(botPlayerNumber),
            startedAt: Date.now(),
            moves: []
        };

        console.log(`   Game state created:`);
        console.log(`     - Player 1: ${game.player1.username}`);
        console.log(`     - Player 2: ${game.player2.username}`);
        console.log(`     - Current turn: ${game.currentTurn}`);
        console.log(`     - Bot player number: ${botPlayerNumber}`);

        this.games.set(gameId, game);
        this.playerGames.set(player.username, gameId);

        this.sendToPlayer(player.ws, {
            type: 'GAME_STARTED',
            gameId,
            playerNumber: userStarts ? 1 : 2,
            opponent: 'Bot',
            currentTurn: 1,
            isBot: true
        });

        kafkaService.publishEvent('GAME_STARTED', {
            gameId,
            player1: game.player1.username,
            player2: game.player2.username,
            isBot: true
        });

        console.log(`🤖 Bot game ${gameId} started: ${player.username} vs Bot (${userStarts ? 'User' : 'Bot'} starts first)`);

        // If bot is Player 1, it must make the first move
        if (!userStarts) {
            console.log(`🤖 Bot is Player 1 - making first move IMMEDIATELY...`);

            // Use setImmediate to execute after current event loop
            setImmediate(() => {
                console.log(`⚡ Executing bot's first move NOW...`);
                this.makeBotMove(gameId);
            });
        } else {
            console.log(`👤 User is Player 1 - waiting for user's first move`);
        }

        console.log(`🤖 ========== BOT GAME CREATION COMPLETE ==========\n`);

        return gameId;
    }

    // Make a move
    makeMove(gameId, username, column) {
        const game = this.games.get(gameId);
        if (!game) {
            return { success: false, error: 'Game not found' };
        }

        if (game.status !== 'active') {
            return { success: false, error: 'Game is not active' };
        }

        const player = game.player1.username === username ? game.player1 : game.player2;
        if (player.playerNumber !== game.currentTurn) {
            return { success: false, error: 'Not your turn' };
        }

        // Validate column
        if (column < 0 || column > 6 || game.board[column] !== 0) {
            return { success: false, error: 'Invalid move' };
        }

        // Find lowest available row
        let row = -1;
        for (let r = 5; r >= 0; r--) {
            if (game.board[r * 7 + column] === 0) {
                row = r;
                break;
            }
        }

        if (row === -1) {
            return { success: false, error: 'Column is full' };
        }

        // Make the move
        const position = row * 7 + column;
        game.board[position] = player.playerNumber;
        game.moves.push({ player: username, column, row, timestamp: Date.now() });

        // Publish analytics
        kafkaService.publishEvent('MOVE_MADE', {
            gameId,
            username,
            column,
            row,
            isBot: false
        });

        // Check for winner
        const winResult = this.checkWinner(game.board);
        if (winResult) {
            return this.endGame(game, winResult.winner, winResult.indices);
        }

        // Switch turn
        game.currentTurn = game.currentTurn === 1 ? 2 : 1;

        // Broadcast move to both players
        this.broadcastToGame(game, {
            type: 'MOVE_MADE',
            player: username,
            column,
            row,
            board: game.board,
            currentTurn: game.currentTurn
        });

        // If bot's turn, make bot move
        const botPlayer = game.player1.username === 'Bot' ? game.player1 : game.player2;
        if (game.isBot && game.currentTurn === botPlayer.playerNumber) {
            console.log(`🤖 Queuing bot move for game ${gameId}...`);
            setTimeout(() => this.makeBotMove(gameId), 1000);
        }

        return { success: true };
    }

    // Bot makes a move
    makeBotMove(gameId) {
        console.log(`\n🤖 ========== BOT MAKING MOVE ==========`);
        console.log(`   Game ID: ${gameId}`);
        try {
            const game = this.games.get(gameId);
            if (!game) {
                console.log(`❌ Game not found: ${gameId}`);
                return;
            }
            if (game.status !== 'active') {
                console.log(`❌ Game not active. Status: ${game.status}`);
                return;
            }
            console.log(`✅ Game found and active`);
            console.log(`   Current turn: ${game.currentTurn}`);
            console.log(`   Board state: ${game.board.filter(c => c !== 0).length} discs placed`);

            const botPlayer = game.player1.username === 'Bot' ? game.player1 : game.player2;
            const userPlayer = game.player1.username === 'Bot' ? game.player2 : game.player1;
            console.log(`   Bot is Player ${botPlayer.playerNumber}, User is Player ${userPlayer.playerNumber}`);

            console.log(`🧠 Calculating bot move...`);
            let botColumn = game.bot.makeMove(game.board);
            console.log(`   Bot selected column: ${botColumn}`);

            // Safety check: If bot failed to pick a valid column, pick first available
            const validMoves = [];
            for (let c = 0; c < 7; c++) {
                if (game.board[c] === 0) validMoves.push(c);
            }

            if (botColumn === -1 || game.board[botColumn] !== 0) {
                if (validMoves.length > 0) {
                    botColumn = validMoves[0];
                    console.log(`⚠️ Bot returned invalid move (${botColumn}), falling back to column ${botColumn}`);
                } else {
                    console.error('❌ Bot has no valid moves but game is active');
                    return;
                }
            }

            // Find row
            let row = -1;
            for (let r = 5; r >= 0; r--) {
                if (game.board[r * 7 + botColumn] === 0) {
                    row = r;
                    break;
                }
            }

            if (row === -1) {
                console.error(`❌ Bot selected full column ${botColumn}`);
                return;
            }

            const position = row * 7 + botColumn;
            game.board[position] = botPlayer.playerNumber;
            game.moves.push({ player: 'Bot', column: botColumn, row, timestamp: Date.now() });

            kafkaService.publishEvent('MOVE_MADE', {
                gameId,
                username: 'Bot',
                column: botColumn,
                row,
                isBot: true
            });

            // Check for winner
            const winResult = this.checkWinner(game.board);
            if (winResult) {
                this.endGame(game, winResult.winner, winResult.indices);
                return;
            }

            // Switch turn back to user
            game.currentTurn = userPlayer.playerNumber;
            console.log(`   Turn switched to Player ${game.currentTurn} (${userPlayer.username})`);

            console.log(`📤 Broadcasting bot move...`);
            this.broadcastToGame(game, {
                type: 'MOVE_MADE',
                player: 'Bot',
                column: botColumn,
                row,
                board: game.board,
                currentTurn: game.currentTurn
            });
        } catch (error) {
            console.error('❌ Error during bot move:', error);
            // Try to recover by resetting turn if possible and notifying client
            const game = this.games.get(gameId);
            if (game) {
                game.currentTurn = 1;
                this.broadcastToGame(game, {
                    type: 'MOVE_MADE',
                    board: game.board,
                    currentTurn: game.currentTurn,
                    error: 'Bot encountered an error, your turn again.'
                });
            }
        }
    }

    // Check for winner
    checkWinner(board) {
        // Check horizontal
        for (let row = 0; row < 6; row++) {
            for (let col = 0; col < 4; col++) {
                const val = board[row * 7 + col];
                if (val !== 0 &&
                    val === board[row * 7 + col + 1] &&
                    val === board[row * 7 + col + 2] &&
                    val === board[row * 7 + col + 3]) {
                    return {
                        winner: val, indices: [
                            row * 7 + col,
                            row * 7 + col + 1,
                            row * 7 + col + 2,
                            row * 7 + col + 3
                        ]
                    };
                }
            }
        }

        // Check vertical
        for (let col = 0; col < 7; col++) {
            for (let row = 0; row < 3; row++) {
                const val = board[row * 7 + col];
                if (val !== 0 &&
                    val === board[(row + 1) * 7 + col] &&
                    val === board[(row + 2) * 7 + col] &&
                    val === board[(row + 3) * 7 + col]) {
                    return {
                        winner: val, indices: [
                            row * 7 + col,
                            (row + 1) * 7 + col,
                            (row + 2) * 7 + col,
                            (row + 3) * 7 + col
                        ]
                    };
                }
            }
        }

        // Check diagonal (positive slope)
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 4; col++) {
                const val = board[row * 7 + col];
                if (val !== 0 &&
                    val === board[(row + 1) * 7 + col + 1] &&
                    val === board[(row + 2) * 7 + col + 2] &&
                    val === board[(row + 3) * 7 + col + 3]) {
                    return {
                        winner: val, indices: [
                            row * 7 + col,
                            (row + 1) * 7 + col + 1,
                            (row + 2) * 7 + col + 2,
                            (row + 3) * 7 + col + 3
                        ]
                    };
                }
            }
        }

        // Check diagonal (negative slope)
        for (let row = 3; row < 6; row++) {
            for (let col = 0; col < 4; col++) {
                const val = board[row * 7 + col];
                if (val !== 0 &&
                    val === board[(row - 1) * 7 + col + 1] &&
                    val === board[(row - 2) * 7 + col + 2] &&
                    val === board[(row - 3) * 7 + col + 3]) {
                    return {
                        winner: val, indices: [
                            row * 7 + col,
                            (row - 1) * 7 + col + 1,
                            (row - 2) * 7 + col + 2,
                            (row - 3) * 7 + col + 3
                        ]
                    };
                }
            }
        }

        // Check for draw
        if (board.every(cell => cell !== 0)) {
            return { winner: 'draw', indices: [] };
        }

        return null;
    }

    // End game
    async endGame(game, winner, indices = []) {
        game.status = 'completed';
        const duration = Math.floor((Date.now() - game.startedAt) / 1000);

        let winnerUsername = null;
        let winnerId = null;

        if (winner === 1) {
            winnerUsername = game.player1.username;
            winnerId = game.player1.userId;
        } else if (winner === 2) {
            winnerUsername = game.player2.username;
            winnerId = game.player2.userId;
        }

        // Save to database
        await database.saveGame({
            gameId: game.id,
            player1Id: game.player1.userId,
            player2Id: game.player2.userId,
            winnerId,
            isBotGame: game.isBot,
            gameState: { board: game.board, moves: game.moves },
            status: 'completed',
            endedAt: new Date(),
            durationSeconds: duration
        });

        // Publish analytics
        kafkaService.publishEvent('GAME_ENDED', {
            gameId: game.id,
            winner: winnerUsername || 'draw',
            duration,
            isBot: game.isBot,
            totalMoves: game.moves.length
        });

        this.broadcastToGame(game, {
            type: 'GAME_ENDED',
            winner: winnerUsername,
            winnerNumber: winner === 'draw' ? null : winner,
            indices: indices,
            board: game.board,
            duration
        });

        // Cleanup
        this.playerGames.delete(game.player1.username);
        if (!game.isBot) {
            this.playerGames.delete(game.player2.username);
        }

        console.log(`🏁 Game ${game.id} ended. Winner: ${winnerUsername || 'Draw'}`);
        return { success: true, winner: winnerUsername };
    }

    // Handle player disconnect
    handleDisconnect(username) {
        const gameId = this.playerGames.get(username);
        if (!gameId) return;

        const game = this.games.get(gameId);
        if (!game || game.status !== 'active') return;

        console.log(`⚠️  Player ${username} disconnected from game ${gameId}`);

        // Set reconnect timeout
        const timeout = setTimeout(() => {
            console.log(`❌ Player ${username} did not reconnect. Forfeiting game.`);
            const winner = game.player1.username === username ? 2 : 1;
            this.endGame(game, winner);
            this.disconnectedPlayers.delete(username);
        }, parseInt(process.env.RECONNECT_TIMEOUT) || 30000);

        this.disconnectedPlayers.set(username, { gameId, timeout });

        // Notify opponent
        const opponent = game.player1.username === username ? game.player2 : game.player1;
        if (opponent.ws) {
            this.sendToPlayer(opponent.ws, {
                type: 'OPPONENT_DISCONNECTED',
                message: `${username} disconnected. Waiting for reconnection...`
            });
        }
    }

    // Handle player reconnect
    handleReconnect(username, ws) {
        const disconnectInfo = this.disconnectedPlayers.get(username);
        if (!disconnectInfo) return null;

        clearTimeout(disconnectInfo.timeout);
        this.disconnectedPlayers.delete(username);

        const game = this.games.get(disconnectInfo.gameId);
        if (!game) return null;

        // Update websocket
        if (game.player1.username === username) {
            game.player1.ws = ws;
        } else if (game.player2.username === username) {
            game.player2.ws = ws;
        }

        console.log(`✅ Player ${username} reconnected to game ${game.id}`);

        // Notify opponent
        const opponent = game.player1.username === username ? game.player2 : game.player1;
        if (opponent.ws) {
            this.sendToPlayer(opponent.ws, {
                type: 'OPPONENT_RECONNECTED',
                message: `${username} reconnected!`
            });
        }

        return {
            gameId: game.id,
            board: game.board,
            currentTurn: game.currentTurn,
            playerNumber: game.player1.username === username ? 1 : 2,
            opponent: opponent.username
        };
    }

    // Helper methods
    sendToPlayer(ws, message) {
        if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify(message));
        }
    }

    broadcastToGame(game, message) {
        this.sendToPlayer(game.player1.ws, message);
        if (!game.isBot && game.player2.ws) {
            this.sendToPlayer(game.player2.ws, message);
        }
    }

    getGame(gameId) {
        return this.games.get(gameId);
    }

    async forfeitGame(gameId, username) {
        const game = this.games.get(gameId);
        if (!game || (game.status !== 'active' && game.status !== 'pending_start')) return;

        console.log(`🏳️ Player ${username} forfeited/cancelled game ${gameId}`);

        const winner = game.player1.username === username ? 2 : 1;

        // Notify of forfeit specifically before ending
        this.broadcastToGame(game, {
            type: 'GAME_FORFEITED',
            message: `Match cancelled by ${username}`,
            forfeiter: username
        });

        return this.endGame(game, winner);
    }

    startMatch(gameId, firstPlayerUsername) {
        const game = this.games.get(gameId);
        if (!game) return;

        game.status = 'active';
        game.currentTurn = game.player1.username === firstPlayerUsername ? 1 : 2;

        console.log(`🚀 Starting Match ${gameId}: ${firstPlayerUsername} goes first.`);

        // Notify both players individually to set their playerNumber correctly
        this.sendToPlayer(game.player1.ws, {
            type: 'GAME_STARTED',
            gameId: game.id,
            playerNumber: 1,
            opponent: game.player2.username,
            currentTurn: game.currentTurn,
            isBot: false
        });

        this.sendToPlayer(game.player2.ws, {
            type: 'GAME_STARTED',
            gameId: game.id,
            playerNumber: 2,
            opponent: game.player1.username,
            currentTurn: game.currentTurn,
            isBot: false
        });

        kafkaService.publishEvent('GAME_STARTED', {
            gameId: game.id,
            player1: game.player1.username,
            player2: game.player2.username,
            isBot: false,
            firstPlayer: firstPlayerUsername
        });
    }

    // Helper method to send message to a single player
    sendToPlayer(ws, message) {
        if (ws && ws.readyState === 1) { // 1 = OPEN
            console.log(`📤 Sending to player: ${message.type}`);
            ws.send(JSON.stringify(message));
        } else {
            console.log(`⚠️  Cannot send to player - WebSocket not open`);
        }
    }

    // Helper method to broadcast message to all players in a game
    broadcastToGame(game, message) {
        console.log(`📡 Broadcasting to game: ${message.type}`);

        // Send to player 1
        if (game.player1 && game.player1.ws) {
            this.sendToPlayer(game.player1.ws, message);
        }

        // Send to player 2
        if (game.player2 && game.player2.ws) {
            this.sendToPlayer(game.player2.ws, message);
        }

        console.log(`✅ Broadcast complete`);
    }

    requestStartDecision(gameId, requesterUsername) {
        const game = this.games.get(gameId);
        if (!game) return;

        const opponent = game.player1.username === requesterUsername ? game.player2 : game.player1;
        this.sendToPlayer(opponent.ws, {
            type: 'START_ORDER_REQUEST',
            requester: requesterUsername,
            gameId: game.id
        });
    }
}

module.exports = new GameManager();
