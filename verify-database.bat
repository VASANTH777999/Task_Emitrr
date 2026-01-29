@echo off
echo ========================================
echo   Database and User Verification Tool
echo ========================================
echo.

echo Step 1: Checking if PostgreSQL is accessible...
psql -U postgres -c "SELECT version();" 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Cannot connect to PostgreSQL
    echo.
    echo Please ensure:
    echo   1. PostgreSQL is installed
    echo   2. PostgreSQL service is running
    echo   3. Password for 'postgres' user is 'postgres'
    echo.
    pause
    exit /b 1
)

echo [OK] PostgreSQL is accessible
echo.

echo Step 2: Checking if database exists...
psql -U postgres -lqt | findstr /C:"connect_four_db" >nul
if %errorlevel% neq 0 (
    echo [WARNING] Database 'connect_four_db' does not exist
    echo.
    echo Creating database...
    psql -U postgres -c "CREATE DATABASE connect_four_db;"
    if %errorlevel% equ 0 (
        echo [OK] Database created successfully
    ) else (
        echo [ERROR] Failed to create database
        pause
        exit /b 1
    )
) else (
    echo [OK] Database 'connect_four_db' exists
)
echo.

echo Step 3: Checking users in database...
node checkUsers.js

echo.
echo ========================================
echo Verification complete!
echo ========================================
pause
