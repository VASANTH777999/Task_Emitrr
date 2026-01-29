const { Pool } = require('pg');
require('dotenv').config();

// In-memory storage fallback
let useInMemory = false;
const inMemoryStorage = {
  users: [],
  games: [],
  nextUserId: 1,
  nextGameId: 1
};

// Database connection pool
const poolConfig = process.env.DATABASE_URL
  ? {
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
  }
  : {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'connect_four_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: false // Use false for local dev by default
  };

const pool = new Pool({
  ...poolConfig,
  connectionTimeoutMillis: 5000,
});

// Test connection
pool.on('error', (err) => {
  console.log('⚠️  Database connection lost, using in-memory mode');
  useInMemory = true;
});

// Initialize database schema
async function initializeDatabase() {
  console.log('\n🔌 Attempting to connect to PostgreSQL...');
  if (process.env.DATABASE_URL) {
    console.log(`   Mode: Using DATABASE_URL (SSL: ${poolConfig.ssl ? 'ENABLED' : 'DISABLED'})`);
  } else {
    console.log(`   Host: ${process.env.DB_HOST || 'localhost'}`);
    console.log(`   Port: ${process.env.DB_PORT || 5432}`);
    console.log(`   Database: ${process.env.DB_NAME || 'connect_four_db'}`);
    console.log(`   User: ${process.env.DB_USER || 'postgres'}`);
  }

  try {
    const client = await pool.connect();
    console.log('✅ PostgreSQL connection established');

    try {
      // Create users table
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username VARCHAR(50) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log('✅ Users table ready');

      // Create games table
      await client.query(`
        CREATE TABLE IF NOT EXISTS games (
          id SERIAL PRIMARY KEY,
          game_id VARCHAR(36) UNIQUE NOT NULL,
          player1_id INTEGER REFERENCES users(id),
          player2_id INTEGER,
          winner_id INTEGER REFERENCES users(id),
          is_bot_game BOOLEAN DEFAULT FALSE,
          game_state JSONB,
          status VARCHAR(20) DEFAULT 'active',
          started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          ended_at TIMESTAMP,
          duration_seconds INTEGER
        )
      `);
      console.log('✅ Games table ready');

      // Create leaderboard view
      await client.query(`
        CREATE OR REPLACE VIEW leaderboard AS
        SELECT 
          u.id,
          u.username,
          COUNT(CASE WHEN g.winner_id = u.id THEN 1 END) as wins,
          COUNT(g.id) as total_games,
          ROUND(
            COUNT(CASE WHEN g.winner_id = u.id THEN 1 END)::NUMERIC / 
            NULLIF(COUNT(g.id), 0) * 100, 
            2
          ) as win_rate
        FROM users u
        LEFT JOIN games g ON (g.player1_id = u.id OR g.player2_id = u.id)
        WHERE g.status = 'completed'
        GROUP BY u.id, u.username
        ORDER BY wins DESC, win_rate DESC
      `);
      console.log('✅ Leaderboard view ready');

      // Check existing users
      const userCount = await client.query('SELECT COUNT(*) as count FROM users');
      console.log(`✅ Database initialized - ${userCount.rows[0].count} existing users`);

      console.log('\n✅ PostgreSQL database connected and initialized');
      console.log('💾 User credentials will persist across server restarts\n');
      useInMemory = false;
    } finally {
      client.release();
    }
  } catch (error) {
    console.log('\n❌ PostgreSQL connection failed!');
    console.log(`   Error: ${error.message}`);
    console.log('\n⚠️  Common issues:');
    console.log('   1. PostgreSQL is not installed');
    console.log('   2. PostgreSQL service is not running');
    console.log('   3. Database "connect_four_db" does not exist');
    console.log('   4. Wrong password in .env file');
    console.log('\n💡 To fix:');
    console.log('   1. Run: setup-database.bat');
    console.log('   2. Or manually: CREATE DATABASE connect_four_db;');
    console.log('\n⚠️  Using in-memory storage mode (data will NOT persist)');
    console.log('❌ Users registered now will be LOST on server restart!\n');
    useInMemory = true;
  }
}

// User operations
async function createUser(username, passwordHash) {
  if (useInMemory) {
    // Check if username exists
    if (inMemoryStorage.users.find(u => u.username === username)) {
      throw new Error('already an existing user try to login');
    }

    const user = {
      id: inMemoryStorage.nextUserId++,
      username,
      password_hash: passwordHash,
      created_at: new Date()
    };

    inMemoryStorage.users.push(user);
    return { id: user.id, username: user.username };
  }

  try {
    const result = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
      [username, passwordHash]
    );
    return result.rows[0];
  } catch (error) {
    if (error.code === '23505') { // Unique violation
      throw new Error('already an existing user try to login');
    }
    throw error;
  }
}

async function getUserByUsername(username) {
  if (useInMemory) {
    const user = inMemoryStorage.users.find(u => u.username === username);
    console.log(`🔍 In-memory lookup for "${username}": ${user ? 'FOUND' : 'NOT FOUND'}`);
    return user;
  }

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );
    const user = result.rows[0];
    console.log(`🔍 Database lookup for "${username}": ${user ? 'FOUND (ID: ' + user.id + ')' : 'NOT FOUND'}`);
    return user;
  } catch (error) {
    console.error('❌ Error getting user:', error.message);
    return null;
  }
}

// Game operations
async function saveGame(gameData) {
  if (useInMemory) {
    const game = {
      id: inMemoryStorage.nextGameId++,
      ...gameData,
      created_at: new Date()
    };
    inMemoryStorage.games.push(game);
    return game;
  }

  try {
    const result = await pool.query(`
      INSERT INTO games (
        game_id, player1_id, player2_id, winner_id, 
        is_bot_game, game_state, status, ended_at, duration_seconds
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      gameData.gameId,
      gameData.player1Id,
      gameData.player2Id,
      gameData.winnerId,
      gameData.isBotGame,
      JSON.stringify(gameData.gameState),
      gameData.status,
      gameData.endedAt,
      gameData.durationSeconds
    ]);
    return result.rows[0];
  } catch (error) {
    console.error('Error saving game:', error.message);
    return null;
  }
}

async function getLeaderboard(limit = 10) {
  if (useInMemory) {
    // Calculate stats from in-memory games
    const userStats = {};

    inMemoryStorage.games.forEach(game => {
      if (game.status !== 'completed') return;

      // Initialize stats for players
      if (game.player1Id && !userStats[game.player1Id]) {
        const user = inMemoryStorage.users.find(u => u.id === game.player1Id);
        if (user) {
          userStats[game.player1Id] = {
            id: user.id,
            username: user.username,
            wins: 0,
            total_games: 0
          };
        }
      }

      if (game.player2Id && !userStats[game.player2Id]) {
        const user = inMemoryStorage.users.find(u => u.id === game.player2Id);
        if (user) {
          userStats[game.player2Id] = {
            id: user.id,
            username: user.username,
            wins: 0,
            total_games: 0
          };
        }
      }

      // Count games and wins
      if (game.player1Id && userStats[game.player1Id]) {
        userStats[game.player1Id].total_games++;
        if (game.winnerId === game.player1Id) {
          userStats[game.player1Id].wins++;
        }
      }

      if (game.player2Id && userStats[game.player2Id]) {
        userStats[game.player2Id].total_games++;
        if (game.winnerId === game.player2Id) {
          userStats[game.player2Id].wins++;
        }
      }
    });

    // Calculate win rates and sort
    const leaderboard = Object.values(userStats)
      .map(stat => ({
        ...stat,
        win_rate: stat.total_games > 0
          ? Math.round((stat.wins / stat.total_games) * 100 * 100) / 100
          : 0
      }))
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.win_rate - a.win_rate;
      })
      .slice(0, limit);

    return leaderboard;
  }

  try {
    const result = await pool.query(
      'SELECT * FROM leaderboard LIMIT $1',
      [limit]
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching leaderboard:', error.message);
    return [];
  }
}

async function getUserStats(userId) {
  if (useInMemory) {
    let wins = 0;
    let total_games = 0;

    inMemoryStorage.games.forEach(game => {
      if (game.status !== 'completed') return;

      if (game.player1Id === userId || game.player2Id === userId) {
        total_games++;
        if (game.winnerId === userId) {
          wins++;
        }
      }
    });

    const win_rate = total_games > 0
      ? Math.round((wins / total_games) * 100 * 100) / 100
      : 0;

    return { wins, total_games, win_rate };
  }

  try {
    const result = await pool.query(
      'SELECT * FROM leaderboard WHERE id = $1',
      [userId]
    );
    return result.rows[0] || { wins: 0, total_games: 0, win_rate: 0 };
  } catch (error) {
    console.error('Error fetching user stats:', error.message);
    return { wins: 0, total_games: 0, win_rate: 0 };
  }
}

module.exports = {
  pool,
  initializeDatabase,
  createUser,
  getUserByUsername,
  saveGame,
  getLeaderboard,
  getUserStats
};
