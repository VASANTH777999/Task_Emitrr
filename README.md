# 🎮 Connect Four By Vasanth - Real-time Multiplayer Game

A full-stack, real-time multiplayer implementation of the classic Connect Four game with competitive AI bot and analytics powered by Kafka.

## ✨ Features

### 🎯 Core Gameplay
- **Real-time Multiplayer**: Play against other players in real-time using WebSockets
- **Competitive AI Bot**: If no opponent is found within 10 seconds, play against an intelligent bot
- **Bot Start Order Selection**: Choose whether you or the bot makes the first move
- **Strategic Bot AI**: Uses Minimax algorithm with alpha-beta pruning for competitive gameplay
- **Reconnection Support**: Disconnect and reconnect within 30 seconds without losing your game
- **Win Detection**: Automatic detection of horizontal, vertical, and diagonal wins

### 🔐 User Management
- **Authentication System**: Secure signup/login with JWT tokens
- **Password Hashing**: Bcrypt encryption for secure password storage
- **Session Persistence**: Stay logged in across browser sessions

### 📊 Analytics & Leaderboard
- **Kafka Integration**: Real-time game analytics via Kafka (with fallback to mock mode)
- **Leaderboard**: Track top players by wins and win rate
- **User Statistics**: Personal stats including wins, total games, and win rate
- **Game Metrics**: Average game duration, games per hour, player vs bot statistics

### 🎨 Modern UI
- **Multi-page Application**: Separate pages for auth, dashboard, and gameplay
- **Beautiful Design**: Glassmorphism, gradients, and smooth animations
- **Responsive Layout**: Works on desktop and mobile devices
- **Real-time Updates**: Live board updates and turn indicators

## 🛠 Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **WebSocket (ws)** - Real-time communication
- **PostgreSQL** - Database for users and game history
- **KafkaJS** - Event streaming for analytics
- **JWT** - Authentication
- **Bcrypt** - Password hashing

### Frontend
- **Vanilla JavaScript** - No framework dependencies
- **WebSocket API** - Real-time game updates
- **Modern CSS** - Animations and responsive design
- **HTML5** - Semantic markup

## 📋 Prerequisites

- **Node.js** (v14 or higher)
- **PostgreSQL** (v12 or higher)
- **Kafka** (optional - will use mock mode if not available)

## 🚀 Quick Start

### 1. Install PostgreSQL

**Windows:**
```bash
# Download and install from: https://www.postgresql.org/download/windows/
# During installation, set password as 'postgres' or update .env file
```

**Create Database:**
```sql
CREATE DATABASE connect_four_db;
```

### 2. Install Kafka (Optional)

If you want real Kafka analytics:
```bash
# Download Kafka from: https://kafka.apache.org/downloads
# Start Zookeeper and Kafka server
```

If Kafka is not available, the application will automatically use mock analytics mode.

### 3. Run the Application

**Single Command Launch:**
```bash
node EmitrrTask.js
```

That's it! The application will:
- ✅ Auto-install all npm dependencies
- ✅ Initialize the database schema
- ✅ Connect to Kafka (or use mock mode)
- ✅ Start the server on http://localhost:3000

## 🌐 Deploy to Railway (Recommended)

**Deploy your Connect Four game online in 5 minutes!**

This project is configured and ready for **Railway** - a platform that fully supports WebSockets and real-time multiplayer games.

### 🚀 Quick Deploy to Railway:

1. **Push to GitHub:**
   ```bash
   git init
   git add .
   git commit -m "Connect Four By Vasanth - Ready for deployment"
   git push origin main
   ```

2. **Deploy on Railway:**
   - Go to https://railway.app
   - Click "Deploy from GitHub repo"
   - Select your repository
   - Add PostgreSQL database
   - Set environment variables
   - Get your live URL!

**📖 Detailed Guide:** See [RAILWAY_DEPLOY.md](RAILWAY_DEPLOY.md) for complete step-by-step instructions.

### ✅ Why Railway?
- ✅ **Full WebSocket Support** - Real-time multiplayer works perfectly
- ✅ **Free Tier** - 500 hours/month (enough for 24/7 operation)
- ✅ **Auto-Deploy** - Push to GitHub, Railway auto-deploys
- ✅ **Built-in PostgreSQL** - Database included
- ✅ **5-Minute Setup** - Fastest deployment option

### ❌ NOT Compatible:
- **Vercel** - Does not support WebSockets (required for real-time gameplay)
- **Netlify** - Does not support WebSockets
- **GitHub Pages** - Static sites only

### 🎯 Alternative Platforms:
- **Render** - Also supports WebSockets - [Guide](DEPLOY_QUICK.md#option-2-deploy-to-render)
- **Heroku** - Classic option - [Guide](DEPLOY_QUICK.md#option-3-deploy-to-heroku)

**Recommended: Use Railway for best experience!**

## 📖 How to Use

### 1. Setup Database (First Time Only)

**Automated Setup (Recommended):**
```bash
setup-database.bat
```

This will:
- ✅ Check PostgreSQL installation
- ✅ Create `connect_four_db` database
- ✅ Initialize tables
- ✅ Verify connection

**Manual Setup:**
```sql
-- Connect to PostgreSQL
psql -U postgres

-- Create database
CREATE DATABASE connect_four_db;
```

### 2. Sign Up / Login
- Open http://localhost:3000
- Create a new account or login with existing credentials
- Minimum username: 3 characters
- Minimum password: 6 characters

**🔐 Important Authentication Notes:**
- ✅ **User credentials persist across server restarts** (stored in PostgreSQL)
- ✅ **Once registered, you can always login with the same credentials**
- ✅ **Passwords are securely hashed** - cannot be retrieved, only verified
- ⚠️ **If PostgreSQL is not running**, users are stored in memory and lost on restart

**Verify Database Connection:**
When you start the server, look for:
```
✅ PostgreSQL database connected and initialized
💾 User credentials will persist across server restarts
```

If you see:
```
❌ PostgreSQL connection failed!
⚠️  Using in-memory storage mode (data will NOT persist)
```
Run `setup-database.bat` to fix the issue.

**Check Existing Users:**
```bash
node checkUsers.js          # List all registered users
```


### 2. Dashboard
- View your personal statistics (wins, win rate)
- Check the global leaderboard
- See game analytics
- Click "Play Now" on the Connect Four card

### 3. Play the Game

**Starting a Game:**
- Click "Play Now" to begin matchmaking
- **Single Player (Bot)**: If you're the only player online, you'll see a "Who starts first?" modal
  - Choose "I'll Start" to make the first move
  - Choose "Bot Starts" to let the AI make the first move (bot places disc immediately)
- **Multiplayer**: If another player is online, you'll be matched automatically
  - After accepting an invite, the host chooses who starts first

**Gameplay:**
- Click on columns to drop your disc
- Discs fall to the lowest available position
- Players alternate turns
- **Win Condition**: Connect 4 discs horizontally, vertically, or diagonally
- **Reconnection**: If disconnected, rejoin within 30 seconds

**Bot Behavior:**
- When bot starts first, it places its disc immediately
- Bot responds within 1 second after your move
- Bot uses strategic AI to challenge you

### 4. Game Results
- View winner/loser/draw results
- Play again or return to dashboard
- Stats automatically update

## 🎮 Game Rules

- **Board**: 7 columns × 6 rows grid
- **Players**: Two players (or player vs bot)
- **Turns**: Players alternate dropping colored discs
- **Gravity**: Discs fall to the lowest available position
- **Win**: First to connect 4 discs in a row (any direction)
- **Draw**: Board fills with no winner

## 🤖 Bot Intelligence

The bot uses a **Minimax algorithm with alpha-beta pruning**:

1. **Immediate Win**: Takes winning moves when available
2. **Block Opponent**: Prevents opponent from winning
3. **Strategic Play**: Evaluates board positions up to 4 moves ahead
4. **Center Preference**: Prioritizes center column for better positioning
5. **Pattern Recognition**: Scores potential winning patterns

## 📊 Analytics Events

The system tracks the following events via Kafka:

- `GAME_STARTED`: New game initiated
- `MOVE_MADE`: Player or bot makes a move
- `GAME_ENDED`: Game completed with winner/draw

**Metrics Tracked:**
- Total games played
- Average game duration
- Player wins vs bot wins
- Games per hour distribution
- User-specific statistics

## 🗄 Database Schema

### Users Table
```sql
- id: SERIAL PRIMARY KEY
- username: VARCHAR(50) UNIQUE
- password_hash: VARCHAR(255)
- created_at: TIMESTAMP
```

### Games Table
```sql
- id: SERIAL PRIMARY KEY
- game_id: VARCHAR(36) UNIQUE
- player1_id: INTEGER
- player2_id: INTEGER
- winner_id: INTEGER
- is_bot_game: BOOLEAN
- game_state: JSONB
- status: VARCHAR(20)
- started_at: TIMESTAMP
- ended_at: TIMESTAMP
- duration_seconds: INTEGER
```

### Leaderboard View
Automatically aggregates wins, total games, and win rates per user.

## 🔧 Configuration

Edit `.env` file to customize:

```env
# Server
PORT=3000

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=connect_four_db
DB_USER=postgres
DB_PASSWORD=postgres

# JWT
JWT_SECRET=your_secret_key

# Kafka (optional)
KAFKA_BROKER=localhost:9092
KAFKA_TOPIC=game-analytics

# Game Settings
MATCHMAKING_TIMEOUT=10000  # 10 seconds
RECONNECT_TIMEOUT=30000    # 30 seconds
```

## 📁 Project Structure

```
Task_emitrr/
├── EmitrrTask.js          # Single-command launcher
├── server.js              # Express server & WebSocket
├── gameManager.js         # Game logic & matchmaking
├── bot.js                 # AI bot with minimax algorithm
├── database.js            # PostgreSQL operations
├── kafka.js               # Kafka analytics service
├── package.json           # Dependencies
├── .env                   # Configuration
└── public/
    ├── index.html         # Multi-page UI
    ├── styles.css         # Modern styling
    └── app.js             # Frontend logic
```

## 🎯 API Endpoints

### Authentication
- `POST /api/auth/register` - Create new account
- `POST /api/auth/login` - Login to existing account

### Game Data
- `GET /api/leaderboard` - Get top 10 players
- `GET /api/stats/:username` - Get user statistics
- `GET /api/analytics` - Get game analytics

### WebSocket Messages
- `AUTH` - Authenticate connection
- `JOIN_QUEUE` - Join matchmaking
- `MAKE_MOVE` - Make a game move
- `RECONNECT` - Reconnect to game

## 🐛 Troubleshooting

### Database Connection Error
```bash
# Ensure PostgreSQL is running
# Check credentials in .env file
# Create database: CREATE DATABASE connect_four_db;
```

### Port Already in Use
```bash
# Change PORT in .env file
# Or kill process using port 3000
```

### Kafka Not Available
```bash
# Application will automatically use mock analytics mode
# No action needed - full functionality maintained
```

## 🚀 Deployment

### Production Checklist
- [ ] Change `JWT_SECRET` to a strong random value
- [ ] Update database credentials
- [ ] Configure Kafka brokers (if using)
- [ ] Set `NODE_ENV=production`
- [ ] Use process manager (PM2, systemd)
- [ ] Set up reverse proxy (nginx)
- [ ] Enable HTTPS

### Example PM2 Deployment
```bash
npm install -g pm2
pm2 start EmitrrTask.js --name "connect-four"
pm2 save
pm2 startup
```

## 🎨 Features Showcase

### ✅ Implemented Requirements
- ✅ Real-time multiplayer with WebSockets
- ✅ 10-second matchmaking timeout
- ✅ Competitive bot with strategic AI
- ✅ 30-second reconnection window
- ✅ In-memory + persistent game storage
- ✅ Leaderboard with wins tracking
- ✅ Multi-page frontend (auth → dashboard → game)
- ✅ Kafka analytics integration
- ✅ Single command launch: `node EmitrrTask.js`

### 🎁 Bonus Features
- ✅ Beautiful modern UI with animations
- ✅ Responsive design for mobile
- ✅ User authentication with JWT
- ✅ Password hashing with bcrypt
- ✅ Graceful Kafka fallback
- ✅ Real-time analytics dashboard
- ✅ Auto-dependency installation

## 📝 License

MIT License - Feel free to use this project for learning or production.

## 👨‍💻 Author

Built for Emitrr Backend Engineering Intern Assignment

---

**Enjoy playing 4 in a Row! 🎮**
