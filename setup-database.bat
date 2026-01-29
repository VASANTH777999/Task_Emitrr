@echo off
echo ========================================
echo   PostgreSQL Setup for Connect Four
echo ========================================
echo.

REM Check if psql is available
where psql >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] PostgreSQL is not installed or not in PATH
    echo.
    echo Please install PostgreSQL from: https://www.postgresql.org/download/windows/
    echo.
    pause
    exit /b 1
)

echo [OK] PostgreSQL is installed
echo.

REM Test connection
echo Testing PostgreSQL connection...
psql -U postgres -c "SELECT version();" >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Cannot connect to PostgreSQL
    echo.
    echo Please ensure:
    echo   1. PostgreSQL service is running
    echo   2. Password for 'postgres' user is 'postgres'
    echo   3. Or update DB_PASSWORD in .env file
    echo.
    echo To start PostgreSQL service:
    echo   - Open Services (services.msc)
    echo   - Find "postgresql-x64-XX" service
    echo   - Click "Start"
    echo.
    pause
    exit /b 1
)

echo [OK] PostgreSQL connection successful
echo.

REM Check if database exists
echo Checking if database 'connect_four_db' exists...
psql -U postgres -lqt | findstr /C:"connect_four_db" >nul
if %errorlevel% neq 0 (
    echo [INFO] Database does not exist. Creating...
    psql -U postgres -c "CREATE DATABASE connect_four_db;"
    if %errorlevel% equ 0 (
        echo [OK] Database 'connect_four_db' created successfully
    ) else (
        echo [ERROR] Failed to create database
        pause
        exit /b 1
    )
) else (
    echo [OK] Database 'connect_four_db' already exists
)
echo.

REM Create tables
echo Creating/verifying tables...
psql -U postgres -d connect_four_db -c "CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username VARCHAR(50) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);"
if %errorlevel% equ 0 (
    echo [OK] Users table ready
) else (
    echo [ERROR] Failed to create users table
    pause
    exit /b 1
)

psql -U postgres -d connect_four_db -c "CREATE TABLE IF NOT EXISTS games (id SERIAL PRIMARY KEY, game_id VARCHAR(36) UNIQUE NOT NULL, player1_id INTEGER REFERENCES users(id), player2_id INTEGER, winner_id INTEGER REFERENCES users(id), is_bot_game BOOLEAN DEFAULT FALSE, game_state JSONB, status VARCHAR(20) DEFAULT 'active', started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, ended_at TIMESTAMP, duration_seconds INTEGER);"
if %errorlevel% equ 0 (
    echo [OK] Games table ready
) else (
    echo [ERROR] Failed to create games table
    pause
    exit /b 1
)

echo.
echo Checking existing users...
psql -U postgres -d connect_four_db -c "SELECT COUNT(*) as user_count FROM users;"

echo.
echo ========================================
echo   Setup Complete!
echo ========================================
echo.
echo PostgreSQL is ready. You can now:
echo   1. Run: node EmitrrTask.js
echo   2. Register new users
echo   3. Users will persist across server restarts
echo.
pause
