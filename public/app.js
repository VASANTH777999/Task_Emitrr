// Application State
const state = {
    token: null,
    username: null,
    ws: null,
    currentPage: 'auth',
    gameId: null,
    playerNumber: null,
    board: Array(42).fill(0),
    currentTurn: 1,
    isMyTurn: false,
    opponent: null,
    isBot: false,
    activeUsers: 0,
    pendingInviter: null
};

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
});

function initializeApp() {
    showPage('auth');
}

// Automatic logout on close
window.onbeforeunload = function () {
    if (state.ws) {
        state.ws.close();
    }
};

// Page Navigation
function showPage(pageName) {
    document.querySelectorAll('.page').forEach(page => page.classList.remove('active'));
    document.getElementById(`${pageName}-page`).classList.add('active');
    state.currentPage = pageName;
}

// Event Listeners
function setupEventListeners() {
    // Auth tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));

            e.target.classList.add('active');
            const tab = e.target.dataset.tab;
            document.getElementById(`${tab}-form`).classList.add('active');
        });
    });

    // Login form
    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        await handleLogin(username, password);
    });

    // Register form
    document.getElementById('register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('register-username').value;
        const password = document.getElementById('register-password').value;
        await handleRegister(username, password);
    });

    // Logout
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // Forgot password / Back to login links
    document.getElementById('forgot-password-link').addEventListener('click', (e) => {
        e.preventDefault();
        // Switch to register tab
        document.querySelector('.tab-btn[data-tab="register"]').click();
    });

    document.getElementById('back-to-login-link').addEventListener('click', (e) => {
        e.preventDefault();
        // Switch to login tab
        document.querySelector('.tab-btn[data-tab="login"]').click();
    });

    // Connect Four card
    document.getElementById('connect-four-card').addEventListener('click', startGame);

    // Back to dashboard
    document.getElementById('back-to-dashboard').addEventListener('click', () => {
        showPage('dashboard');
        loadDashboardData();
    });

    // Modal buttons
    document.getElementById('play-again-btn').addEventListener('click', () => {
        hideModal();
        startGame();
    });

    document.getElementById('view-reason-btn').addEventListener('click', () => {
        if (state.winningIndices && state.winningIndices.length > 0) {
            hideModal();
            highlightWinningPattern(state.winningIndices);

            const winnerName = state.winner === state.username ? 'You' : state.winner;
            const reason = `Winning pattern found by ${winnerName}! Redirecting in 10s...`;

            // Show reason in status
            document.getElementById('game-status').classList.remove('hidden');
            updateGameStatus(reason);

            // Redirect after 10 seconds
            setTimeout(() => {
                showPage('dashboard');
                loadDashboardData();
            }, 10000);
        } else {
            hideModal();
            showPage('dashboard');
            loadDashboardData();
        }
    });

    // Start Order Modal buttons
    document.getElementById('start-me-btn').addEventListener('click', () => {
        console.log('✋ User clicked: "I\'ll Start"');
        if (state.isBotInvitation) {
            console.log('🎮 Bot game - User will start first');
            hideStartOrderModal();
            joinQueue('user'); // User starts, bot is player 2
        } else if (state.gameId) {
            console.log('👥 Multiplayer game - User will start first');
            // Multiplayer: tell server I start (Player 1)
            state.ws.send(JSON.stringify({
                type: 'SET_START_ORDER',
                gameId: state.gameId,
                firstPlayer: state.username
            }));
            hideStartOrderModal();
        }
    });

    document.getElementById('start-alt-btn').addEventListener('click', () => {
        if (state.isBotInvitation) {
            console.log('🤖 User clicked: "Bot Starts"');
            console.log('🎮 Bot game - Bot will start first');
            hideStartOrderModal();
            joinQueue('bot'); // Bot starts, bot is player 1
        } else if (state.gameId) {
            console.log('👥 User clicked: "Ask other user to decide"');
            // Multiplayer: delegate to other user
            state.ws.send(JSON.stringify({
                type: 'REQUEST_START_ORDER_DECISION',
                gameId: state.gameId
            }));
            hideStartOrderModal();
        }
    });

    // Start Decision Modal buttons (Recipient)
    document.getElementById('decide-me-btn').addEventListener('click', () => {
        if (state.pendingOrderGameId) {
            state.ws.send(JSON.stringify({
                type: 'SET_START_ORDER',
                gameId: state.pendingOrderGameId,
                firstPlayer: state.username
            }));
            hideStartDecisionModal();
        }
    });

    document.getElementById('decide-them-btn').addEventListener('click', () => {
        if (state.pendingOrderGameId && state.pendingOrderRequester) {
            state.ws.send(JSON.stringify({
                type: 'SET_START_ORDER',
                gameId: state.pendingOrderGameId,
                firstPlayer: state.pendingOrderRequester
            }));
            hideStartDecisionModal();
        }
    });

    document.getElementById('decide-ask-back-btn').addEventListener('click', () => {
        if (state.pendingOrderGameId) {
            state.ws.send(JSON.stringify({
                type: 'REQUEST_START_ORDER_DECISION',
                gameId: state.pendingOrderGameId
            }));
            hideStartDecisionModal();
        }
    });

    // Invitation Modal
    document.getElementById('accept-invite-btn').addEventListener('click', () => {
        if (state.pendingInviter) {
            state.ws.send(JSON.stringify({
                type: 'ACCEPT_INVITE',
                inviter: state.pendingInviter
            }));
            hideInviteModal();
        }
    });

    document.getElementById('decline-invite-btn').addEventListener('click', () => {
        hideInviteModal();
    });

    // Exit Game
    document.getElementById('exit-game-btn').addEventListener('click', () => {
        if (confirm('Are you sure you want to exit the match? This will count as a forfeit.')) {
            state.ws.send(JSON.stringify({
                type: 'FORFEIT_GAME',
                gameId: state.gameId
            }));
        }
    });

    // Reconnection Modal
    document.getElementById('reconnect-confirm-btn').addEventListener('click', () => {
        state.ws.send(JSON.stringify({
            type: 'RECONNECT'
        }));
        hideReconnectModal();
    });

    document.getElementById('reconnect-cancel-btn').addEventListener('click', () => {
        state.ws.send(JSON.stringify({
            type: 'CANCEL_RECONNECT',
            gameId: state.pendingGameId
        }));
        hideReconnectModal();
    });
}

// Authentication
async function handleLogin(username, password) {
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (data.success) {
            state.token = data.token;
            state.username = data.user.username;

            connectWebSocket();
            showPage('dashboard');
            loadDashboardData();
        } else {
            showError('login-error', data.error || 'Login failed');
        }
    } catch (error) {
        showError('login-error', 'Connection error. Please try again.');
    }
}

async function handleRegister(username, password) {
    try {
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (data.success) {
            state.token = data.token;
            state.username = data.user.username;

            connectWebSocket();
            showPage('dashboard');
            loadDashboardData();
        } else {
            showError('register-error', data.error || 'Registration failed');
        }
    } catch (error) {
        showError('register-error', 'Connection error. Please try again.');
    }
}

function handleLogout() {
    state.token = null;
    state.username = null;

    if (state.ws) {
        state.ws.close();
    }

    showPage('auth');
}

function showError(elementId, message) {
    const errorElement = document.getElementById(elementId);
    errorElement.textContent = message;
    errorElement.classList.add('show');

    setTimeout(() => {
        errorElement.classList.remove('show');
    }, 5000);
}

// WebSocket Connection
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    state.ws = new WebSocket(wsUrl);

    state.ws.onopen = () => {
        console.log('✅ WebSocket connected');
        // Authenticate
        state.ws.send(JSON.stringify({
            type: 'AUTH',
            token: state.token
        }));
    };

    state.ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleWebSocketMessage(message);
    };

    state.ws.onclose = () => {
        console.log('🔌 WebSocket disconnected');
        // Attempt reconnection
        setTimeout(() => {
            if (state.token) {
                connectWebSocket();
            }
        }, 3000);
    };

    state.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function handleWebSocketMessage(message) {
    console.log('📨 Received:', message);

    switch (message.type) {
        case 'AUTH_SUCCESS':
            console.log('✅ Authenticated as', message.username);
            break;

        case 'WAITING_FOR_OPPONENT':
            updateGameStatus('Searching for opponent...');
            break;

        case 'GAME_STARTED':
            handleGameStarted(message);
            hideInviteModal();
            hideStartOrderModal();
            hideStartDecisionModal();
            break;

        case 'MATCH_ESTABLISHED':
            handleMatchEstablished(message);
            break;

        case 'START_ORDER_REQUEST':
            handleStartOrderRequest(message);
            break;

        case 'INVITE_RECEIVED':
            handleInviteReceived(message);
            break;

        case 'MOVE_MADE':
            handleMoveMade(message);
            break;

        case 'GAME_ENDED':
            handleGameEnded(message);
            break;

        case 'OPPONENT_DISCONNECTED':
            updateGameStatus(message.message);
            break;

        case 'OPPONENT_RECONNECTED':
            updateGameStatus('Opponent reconnected! Game continues.');
            break;

        case 'RECONNECTED':
            handleReconnected(message);
            break;

        case 'RECONNECT_AVAILABLE':
            handleReconnectAvailable(message);
            break;

        case 'GAME_FORFEITED':
            handleGameForfeited(message);
            break;

        case 'MOVE_ERROR':
            console.error('Move error:', message.error);
            break;

        case 'ERROR':
            console.error('Error:', message.error);
            break;

        case 'ACTIVE_USERS':
            state.activeUsers = message.count;
            const activeUsersDisplay = document.getElementById('active-users-count');
            if (activeUsersDisplay) {
                activeUsersDisplay.textContent = state.activeUsers;
            }
            break;
    }
}

// Dashboard
async function loadDashboardData() {
    document.getElementById('username-display').textContent = state.username;
    document.getElementById('game-username-display').textContent = state.username;

    // Load user stats
    try {
        const statsResponse = await fetch(`/api/stats/${state.username}`);
        const statsData = await statsResponse.json();

        if (statsData.success) {
            document.getElementById('user-wins').textContent = statsData.stats.wins || 0;
            document.getElementById('user-winrate').textContent = `${statsData.stats.win_rate || 0}%`;
        }
    } catch (error) {
        console.error('Failed to load stats:', error);
    }

    // Load leaderboard
    try {
        const leaderboardResponse = await fetch('/api/leaderboard');
        const leaderboardData = await leaderboardResponse.json();

        if (leaderboardData.success) {
            displayLeaderboard(leaderboardData.leaderboard);
        }
    } catch (error) {
        console.error('Failed to load leaderboard:', error);
    }

    // Load analytics
    try {
        const analyticsResponse = await fetch('/api/analytics');
        const analyticsData = await analyticsResponse.json();

        if (analyticsData.success) {
            displayAnalytics(analyticsData.analytics);
        }
    } catch (error) {
        console.error('Failed to load analytics:', error);
    }
}

function displayLeaderboard(leaderboard) {
    const container = document.getElementById('leaderboard-container');

    if (leaderboard.length === 0) {
        container.innerHTML = '<div class="loading">No games played yet</div>';
        return;
    }

    container.innerHTML = leaderboard.map((player, index) => {
        const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : '';
        return `
      <div class="leaderboard-item">
        <div class="leaderboard-rank ${rankClass}">${index + 1}</div>
        <div class="leaderboard-name">${player.username}</div>
        <div class="leaderboard-stats">
          <span>Wins: <strong>${player.wins}</strong></span>
          <span>Games: <strong>${player.total_games}</strong></span>
          <span>Win Rate: <strong>${player.win_rate}%</strong></span>
        </div>
      </div>
    `;
    }).join('');
}

function displayAnalytics(analytics) {
    document.getElementById('total-games').textContent = analytics.totalGames;
    document.getElementById('avg-duration').textContent = `${analytics.averageGameDuration}s`;
    document.getElementById('player-wins').textContent = analytics.playerWins;
    document.getElementById('bot-wins').textContent = analytics.botWins;
}

// Game Functions
function startGame() {
    console.log('🎮 Starting game... Active users:', state.activeUsers);

    // Always show "Who starts first?" modal for bot games
    // For multiplayer, show it after match is established
    if (state.activeUsers <= 1) {
        console.log('🤖 Single player detected - showing start order modal for bot game');
        showStartOrderModal(true); // true = bot match
    } else {
        console.log('👥 Multiple players online - joining matchmaking queue');
        // Multiplayer: join queue first, we'll ask after match established
        joinQueue('user');
    }
}

function showStartOrderModal(isBotMatch) {
    console.log(`📋 Showing start order modal - Bot match: ${isBotMatch}`);
    state.isBotInvitation = isBotMatch;
    const altBtnText = document.getElementById('start-alt-text');
    const modalTitle = document.getElementById('start-order-title');
    const modalSubtitle = document.getElementById('start-order-subtitle');

    if (isBotMatch) {
        altBtnText.textContent = 'Bot Starts';
        modalTitle.textContent = 'Who starts first?';
        modalSubtitle.textContent = 'Choose who makes the first move against the AI bot.';
        console.log('🤖 Modal configured for bot game');
    } else {
        altBtnText.textContent = 'Ask other user to decide';
        modalTitle.textContent = 'Who starts first?';
        modalSubtitle.textContent = 'Choose who makes the first move in this match.';
        console.log('👥 Modal configured for multiplayer game');
    }

    document.getElementById('start-order-modal').classList.remove('hidden');
}

function hideStartOrderModal() {
    document.getElementById('start-order-modal').classList.add('hidden');
}

function handleMatchEstablished(message) {
    console.log(`Match established! Role: ${message.role}, Opponent: ${message.opponent}`);
    state.gameId = message.gameId;
    state.opponent = message.opponent;

    if (message.role === 'host') {
        // I am the inviter, I get to choose or delegate
        showStartOrderModal(false);
        updateGameStatus(`Match established with ${message.opponent}. Picking start order...`);
    } else {
        // I am the guest, waiting for host
        updateGameStatus(`Match established! Waiting for ${message.opponent} to decide start order...`);
        showPage('game'); // Transition to game page to show status
        // Hide invite modal if still visible
        hideInviteModal();
    }
}

function handleStartOrderRequest(message) {
    console.log(`Start order decision requested by ${message.requester}`);
    state.pendingOrderGameId = message.gameId;
    state.pendingOrderRequester = message.requester;
    document.getElementById('order-requester-name').textContent = message.requester;

    // Clear any other modals
    hideStartOrderModal();
    hideInviteModal();

    showStartDecisionModal();
}

function showStartDecisionModal() {
    document.getElementById('start-decision-modal').classList.remove('hidden');
}

function hideStartDecisionModal() {
    document.getElementById('start-decision-modal').classList.add('hidden');
    state.pendingOrderGameId = null;
    state.pendingOrderRequester = null;
}

function handleInviteReceived(message) {
    console.log('Received match challenge from:', message.inviter);
    state.pendingInviter = message.inviter;
    document.getElementById('inviter-name').textContent = message.inviter;
    // Hide other potential setup modals
    hideStartOrderModal();
    hideStartDecisionModal();
    showInviteModal();
}

function showInviteModal() {
    document.getElementById('invite-modal').classList.remove('hidden');
}

function hideInviteModal() {
    document.getElementById('invite-modal').classList.add('hidden');
    state.pendingInviter = null;
}

function joinQueue(startPreference) {
    console.log(`🎯 Joining queue with start preference: "${startPreference}"`);
    showPage('game');
    document.getElementById('game-status').classList.remove('hidden');
    document.getElementById('game-info').classList.add('hidden');
    document.getElementById('game-board-container').classList.add('hidden');

    updateGameStatus('Joining matchmaking queue...');

    // Join queue
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        console.log('📤 Sending JOIN_QUEUE message to server');
        state.ws.send(JSON.stringify({
            type: 'JOIN_QUEUE',
            startPreference: startPreference
        }));
    }
}

function handleGameStarted(message) {
    state.gameId = message.gameId;
    state.playerNumber = message.playerNumber;
    state.opponent = message.opponent;
    state.currentTurn = message.currentTurn;
    state.isMyTurn = state.currentTurn === state.playerNumber;
    state.isBot = message.isBot || false;
    state.board = Array(42).fill(0);

    // Update UI
    document.getElementById('game-status').classList.add('hidden');
    document.getElementById('game-info').classList.remove('hidden');
    document.getElementById('game-board-container').classList.remove('hidden');
    document.getElementById('game-actions').classList.remove('hidden');

    document.getElementById('player1-name').textContent =
        state.playerNumber === 1 ? 'You' : state.opponent;
    document.getElementById('player2-name').textContent =
        state.playerNumber === 2 ? 'You' : state.opponent;

    updateTurnIndicator();
    createBoard();
    updateBoard(); // Ensure board shows initial state
}

function createBoard() {
    const boardElement = document.getElementById('game-board');
    boardElement.innerHTML = '';

    for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 7; col++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.row = row;
            cell.dataset.col = col;

            cell.addEventListener('click', () => handleCellClick(col));

            boardElement.appendChild(cell);
        }
    }
}

function handleCellClick(column) {
    if (!state.isMyTurn) {
        console.log('Not your turn');
        return;
    }

    // Check if column is full
    if (state.board[column] !== 0) {
        console.log('Column is full');
        return;
    }

    // Send move to server
    state.isMyTurn = false; // Prevent double-clicks
    state.ws.send(JSON.stringify({
        type: 'MAKE_MOVE',
        gameId: state.gameId,
        column: column
    }));
}

function handleMoveMade(message) {
    console.log(`\n📥 MOVE_MADE received:`);
    console.log(`   Player: ${message.player}`);
    console.log(`   Column: ${message.column}`);
    console.log(`   Row: ${message.row}`);
    console.log(`   Current turn: ${message.currentTurn}`);
    console.log(`   Is bot move: ${message.player === 'Bot'}`);

    state.board = message.board;
    state.currentTurn = message.currentTurn;
    state.isMyTurn = state.currentTurn === state.playerNumber;

    console.log(`   Board updated - ${state.board.filter(c => c !== 0).length} discs on board`);
    console.log(`   My turn now: ${state.isMyTurn}`);

    updateBoard();
    updateTurnIndicator();

    if (message.error) {
        console.warn('Move message contained error:', message.error);
        updateGameStatus(message.error);
        setTimeout(() => updateGameStatus(''), 3000);
    }

    console.log(`✅ Move processed and board updated\n`);
}

function updateBoard() {
    const cells = document.querySelectorAll('.cell');

    cells.forEach((cell, index) => {
        const value = state.board[index];
        cell.innerHTML = '';

        if (value !== 0) {
            const disc = document.createElement('div');
            disc.className = `disc ${value === 1 ? 'red' : 'yellow'}`;
            cell.appendChild(disc);
            cell.classList.add('filled');
        } else {
            cell.classList.remove('filled');
        }
    });
}

function updateTurnIndicator() {
    const indicator = document.getElementById('turn-indicator');

    if (state.isMyTurn) {
        indicator.textContent = 'Your Turn';
        indicator.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
    } else {
        indicator.textContent = `${state.opponent}'s Turn`;
        indicator.style.background = 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)';
    }
}

function updateGameStatus(message) {
    document.querySelector('.status-message').textContent = message;
}

function handleGameEnded(message) {
    state.board = message.board;
    updateBoard();

    const isWinner = message.winnerNumber === state.playerNumber;
    const isDraw = message.winner === null;

    let icon, title, text;

    if (isDraw) {
        icon = '🤝';
        title = "It's a Draw!";
        text = 'Good game! Try again for a decisive victory.';
    } else if (isWinner) {
        icon = '🎉';
        title = 'You Won!';
        text = 'Congratulations on your victory!';
    } else {
        icon = '😔';
        title = 'You Lost';
        text = `${message.winner} won this round. Better luck next time!`;
    }

    document.getElementById('result-icon').textContent = icon;
    document.getElementById('result-title').textContent = title;
    document.getElementById('result-message').textContent = text;

    state.winningIndices = message.indices;
    state.winner = message.winner;

    showModal();
}

function highlightWinningPattern(indices) {
    const cells = document.querySelectorAll('.cell');
    indices.forEach(index => {
        const cell = cells[index];
        const disc = cell.querySelector('.disc');
        if (disc) {
            disc.classList.add('winning');
            // Change background of cells in winning pattern
            cell.style.background = 'radial-gradient(circle, #fbbf24 0%, #d97706 100%)';
        }
    });
}

function showModal() {
    document.getElementById('game-result-modal').classList.remove('hidden');
}

function hideModal() {
    document.getElementById('game-result-modal').classList.add('hidden');
}

function handleReconnectAvailable(message) {
    state.pendingGameId = message.gameId;
    document.getElementById('reconnect-opponent').textContent = message.opponent;
    showReconnectModal();
}

function showReconnectModal() {
    document.getElementById('reconnect-modal').classList.remove('hidden');
}

function hideReconnectModal() {
    document.getElementById('reconnect-modal').classList.add('hidden');
}

function handleGameForfeited(message) {
    document.getElementById('result-icon').textContent = '🏳️';
    document.getElementById('result-title').textContent = 'Match Cancelled';
    document.getElementById('result-message').textContent = message.message;

    document.getElementById('game-actions').classList.add('hidden');

    showModal();
}

function handleReconnected(message) {
    state.gameId = message.gameId;
    state.playerNumber = message.playerNumber;
    state.opponent = message.opponent;
    state.board = message.board;
    state.currentTurn = message.currentTurn;
    state.isMyTurn = state.currentTurn === state.playerNumber;

    showPage('game');
    document.getElementById('game-status').classList.add('hidden');
    document.getElementById('game-info').classList.remove('hidden');
    document.getElementById('game-board-container').classList.remove('hidden');
    document.getElementById('game-actions').classList.remove('hidden');

    document.getElementById('player1-name').textContent =
        state.playerNumber === 1 ? 'You' : state.opponent;
    document.getElementById('player2-name').textContent =
        state.playerNumber === 2 ? 'You' : state.opponent;

    createBoard();
    updateBoard();
    updateTurnIndicator();
}
