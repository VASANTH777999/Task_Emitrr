class ConnectFourBot {
    constructor(playerNumber) {
        this.playerNumber = playerNumber;
        this.opponentNumber = playerNumber === 1 ? 2 : 1;
    }

    // Main bot decision function
    makeMove(board) {
        const startTime = Date.now();

        // Try to win immediately
        const winningMove = this.findWinningMove(board, this.playerNumber);
        if (winningMove !== -1) {
            console.log(`🤖 Bot found winning move: column ${winningMove}`);
            return winningMove;
        }

        // Block opponent's winning move
        const blockingMove = this.findWinningMove(board, this.opponentNumber);
        if (blockingMove !== -1) {
            console.log(`🤖 Bot blocking opponent at column ${blockingMove}`);
            return blockingMove;
        }

        // Use minimax for strategic play
        const bestMove = this.minimax(board, 4, -Infinity, Infinity, true).column;

        const elapsedTime = Date.now() - startTime;
        console.log(`🤖 Bot calculated move in ${elapsedTime}ms: column ${bestMove}`);

        return bestMove;
    }

    // Minimax algorithm with alpha-beta pruning
    minimax(board, depth, alpha, beta, maximizingPlayer) {
        const validMoves = this.getValidMoves(board);

        const winResult = this.checkWinner(board);
        if (winResult) {
            if (winResult.winner === this.playerNumber) {
                return { column: -1, score: 10000 };
            } else if (winResult.winner === this.opponentNumber) {
                return { column: -1, score: -10000 };
            } else if (winResult.winner === 'draw') {
                return { column: -1, score: 0 };
            }
        }

        if (depth === 0 || validMoves.length === 0) {
            return { column: -1, score: this.evaluateBoard(board) };
        }

        if (maximizingPlayer) {
            let maxScore = -Infinity;
            let bestColumn = validMoves[0];

            for (const col of validMoves) {
                const newBoard = this.simulateMove(board, col, this.playerNumber);
                const score = this.minimax(newBoard, depth - 1, alpha, beta, false).score;

                if (score > maxScore) {
                    maxScore = score;
                    bestColumn = col;
                }

                alpha = Math.max(alpha, score);
                if (beta <= alpha) break; // Alpha-beta pruning
            }

            return { column: bestColumn, score: maxScore };
        } else {
            let minScore = Infinity;
            let bestColumn = validMoves[0];

            for (const col of validMoves) {
                const newBoard = this.simulateMove(board, col, this.opponentNumber);
                const score = this.minimax(newBoard, depth - 1, alpha, beta, true).score;

                if (score < minScore) {
                    minScore = score;
                    bestColumn = col;
                }

                beta = Math.min(beta, score);
                if (beta <= alpha) break; // Alpha-beta pruning
            }

            return { column: bestColumn, score: minScore };
        }
    }

    // Find immediate winning move
    findWinningMove(board, player) {
        const validMoves = this.getValidMoves(board);

        for (const col of validMoves) {
            const testBoard = this.simulateMove(board, col, player);
            const winResult = this.checkWinner(testBoard);
            if (winResult && winResult.winner === player) {
                return col;
            }
        }

        return -1;
    }

    // Evaluate board position
    evaluateBoard(board) {
        let score = 0;

        // Center column preference
        const centerCol = 3;
        let centerCount = 0;
        for (let r = 0; r < 6; r++) {
            if (board[r * 7 + centerCol] === this.playerNumber) centerCount++;
        }
        score += centerCount * 3;

        // Evaluate all possible windows of 4
        score += this.scorePosition(board, this.playerNumber);
        score -= this.scorePosition(board, this.opponentNumber);

        return score;
    }

    scorePosition(board, player) {
        let score = 0;

        // Check horizontal
        for (let row = 0; row < 6; row++) {
            for (let col = 0; col < 4; col++) {
                const window = [
                    board[row * 7 + col],
                    board[row * 7 + col + 1],
                    board[row * 7 + col + 2],
                    board[row * 7 + col + 3]
                ];
                score += this.evaluateWindow(window, player);
            }
        }

        // Check vertical
        for (let col = 0; col < 7; col++) {
            for (let row = 0; row < 3; row++) {
                const window = [
                    board[row * 7 + col],
                    board[(row + 1) * 7 + col],
                    board[(row + 2) * 7 + col],
                    board[(row + 3) * 7 + col]
                ];
                score += this.evaluateWindow(window, player);
            }
        }

        // Check diagonal (positive slope)
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 4; col++) {
                const window = [
                    board[row * 7 + col],
                    board[(row + 1) * 7 + col + 1],
                    board[(row + 2) * 7 + col + 2],
                    board[(row + 3) * 7 + col + 3]
                ];
                score += this.evaluateWindow(window, player);
            }
        }

        // Check diagonal (negative slope)
        for (let row = 3; row < 6; row++) {
            for (let col = 0; col < 4; col++) {
                const window = [
                    board[row * 7 + col],
                    board[(row - 1) * 7 + col + 1],
                    board[(row - 2) * 7 + col + 2],
                    board[(row - 3) * 7 + col + 3]
                ];
                score += this.evaluateWindow(window, player);
            }
        }

        return score;
    }

    evaluateWindow(window, player) {
        let score = 0;
        const opponent = player === 1 ? 2 : 1;

        const playerCount = window.filter(cell => cell === player).length;
        const emptyCount = window.filter(cell => cell === 0).length;
        const opponentCount = window.filter(cell => cell === opponent).length;

        if (playerCount === 4) score += 100;
        else if (playerCount === 3 && emptyCount === 1) score += 5;
        else if (playerCount === 2 && emptyCount === 2) score += 2;

        if (opponentCount === 3 && emptyCount === 1) score -= 4;

        return score;
    }

    getValidMoves(board) {
        const validMoves = [];
        for (let col = 0; col < 7; col++) {
            if (board[col] === 0) {
                validMoves.push(col);
            }
        }
        return validMoves;
    }

    simulateMove(board, col, player) {
        const newBoard = [...board];
        for (let row = 5; row >= 0; row--) {
            const index = row * 7 + col;
            if (newBoard[index] === 0) {
                newBoard[index] = player;
                break;
            }
        }
        return newBoard;
    }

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
}

module.exports = ConnectFourBot;
