const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'connect_four_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
});

async function checkUsers() {
    try {
        console.log('🔍 Checking existing users in database...\n');

        const result = await pool.query('SELECT id, username, created_at FROM users ORDER BY id');

        if (result.rows.length === 0) {
            console.log('❌ No users found in database');
            console.log('\n💡 Tip: Register a new account to create your first user');
        } else {
            console.log(`✅ Found ${result.rows.length} user(s):\n`);
            result.rows.forEach(user => {
                console.log(`  ID: ${user.id}`);
                console.log(`  Username: ${user.username}`);
                console.log(`  Created: ${user.created_at}`);
                console.log('  ---');
            });

            console.log('\n✅ All these users should be able to login with their original passwords');
            console.log('💡 If login fails, check the server console for detailed error messages');
        }

        await pool.end();
    } catch (error) {
        console.error('❌ Error connecting to database:', error.message);
        console.log('\n💡 Make sure PostgreSQL is running and database exists');
        console.log('   Run: CREATE DATABASE connect_four_db;');
    }
}

checkUsers();
