#!/usr/bin/env node

/**
 * 🎮 4-IN-A-ROW GAME LAUNCHER
 * 
 * Single command to run the entire application:
 * node EmitrrTask.js
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('\n╔════════════════════════════════════════════════════════╗');
console.log('║                                                        ║');
console.log('║           🚀  EMITRR TASK LAUNCHER  🚀                ║');
console.log('║         4-in-a-Row Multiplayer Game                   ║');
console.log('║                                                        ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

// Check if node_modules exists
const nodeModulesPath = path.join(__dirname, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
    console.log('📦 Installing dependencies...\n');

    const install = spawn('npm', ['install'], {
        cwd: __dirname,
        stdio: 'inherit',
        shell: true
    });

    install.on('close', (code) => {
        if (code !== 0) {
            console.error('❌ Failed to install dependencies');
            process.exit(1);
        }
        console.log('\n✅ Dependencies installed successfully\n');
        startServer();
    });
} else {
    startServer();
}

function startServer() {
    console.log('🎯 Starting game server...\n');

    // Start the server
    const { startServer } = require('./server');
    startServer();
}
