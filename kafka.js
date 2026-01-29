const { Kafka, logLevel } = require('kafkajs');
require('dotenv').config();

class KafkaService {
    constructor() {
        this.isEnabled = false;
        this.producer = null;
        this.consumer = null;
        this.analytics = {
            totalGames: 0,
            totalMoves: 0,
            playerWins: 0,
            botWins: 0,
            draws: 0,
            gameDurations: [],
            gamesPerHour: {},
            userMetrics: {}
        };
    }

    async initialize() {
        try {
            const kafka = new Kafka({
                clientId: process.env.KAFKA_CLIENT_ID || 'connect-four-game',
                brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
                logLevel: logLevel.WARN, // Reduce log noise
                retry: {
                    retries: 1, // Minimize retries to fail fast if not available
                    initialRetryTime: 100
                }
            });

            this.producer = kafka.producer();
            this.consumer = kafka.consumer({ groupId: 'analytics-group' });

            // Attempt connection with a short timeout
            await Promise.race([
                Promise.all([this.producer.connect(), this.consumer.connect()]),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 2000))
            ]);

            await this.consumer.subscribe({ topic: process.env.KAFKA_TOPIC || 'game-analytics' });

            this.isEnabled = true;
            console.log('✅ Kafka connected successfully');

            // Start consuming analytics events
            this.startConsumer();
        } catch (error) {
            // Clean error message without stack trace for expected connection failures
            console.log('⚠️  Kafka not available (using mock analytics mode)');
            this.isEnabled = false;
        }
    }

    async publishEvent(eventType, data) {
        const event = {
            eventType,
            timestamp: new Date().toISOString(),
            data
        };

        if (this.isEnabled) {
            try {
                await this.producer.send({
                    topic: process.env.KAFKA_TOPIC || 'game-analytics',
                    messages: [{ value: JSON.stringify(event) }]
                });
            } catch (error) {
                console.error('Kafka publish error:', error.message);
                this.processEventLocally(event);
            }
        } else {
            // Mock mode - process locally
            this.processEventLocally(event);
        }
    }

    processEventLocally(event) {
        const { eventType, data } = event;

        switch (eventType) {
            case 'GAME_STARTED':
                this.analytics.totalGames++;
                const hour = new Date().getHours();
                this.analytics.gamesPerHour[hour] = (this.analytics.gamesPerHour[hour] || 0) + 1;
                break;

            case 'MOVE_MADE':
                this.analytics.totalMoves++;
                if (data.username && !data.isBot) {
                    if (!this.analytics.userMetrics[data.username]) {
                        this.analytics.userMetrics[data.username] = { moves: 0, games: 0, wins: 0 };
                    }
                    this.analytics.userMetrics[data.username].moves++;
                }
                break;

            case 'GAME_ENDED':
                if (data.duration) {
                    this.analytics.gameDurations.push(data.duration);
                }
                if (data.winner === 'draw') {
                    this.analytics.draws++;
                } else if (data.isBot) {
                    this.analytics.botWins++;
                } else {
                    this.analytics.playerWins++;
                    if (data.winner && this.analytics.userMetrics[data.winner]) {
                        this.analytics.userMetrics[data.winner].wins++;
                    }
                }
                break;
        }
    }

    async startConsumer() {
        if (!this.isEnabled) return;

        await this.consumer.run({
            eachMessage: async ({ topic, partition, message }) => {
                try {
                    const event = JSON.parse(message.value.toString());
                    console.log('📊 Analytics Event:', event.eventType, event.data);
                    this.processEventLocally(event);
                } catch (error) {
                    console.error('Error processing Kafka message:', error.message);
                }
            }
        });
    }

    getAnalytics() {
        const avgDuration = this.analytics.gameDurations.length > 0
            ? this.analytics.gameDurations.reduce((a, b) => a + b, 0) / this.analytics.gameDurations.length
            : 0;

        // Find most frequent winners
        const winners = Object.entries(this.analytics.userMetrics)
            .map(([username, stats]) => ({ username, wins: stats.wins }))
            .sort((a, b) => b.wins - a.wins)
            .slice(0, 5);

        return {
            totalGames: this.analytics.totalGames,
            totalMoves: this.analytics.totalMoves,
            playerWins: this.analytics.playerWins,
            botWins: this.analytics.botWins,
            draws: this.analytics.draws,
            averageGameDuration: Math.round(avgDuration),
            gamesPerHour: this.analytics.gamesPerHour,
            topWinners: winners,
            userMetrics: this.analytics.userMetrics
        };
    }

    async disconnect() {
        if (this.isEnabled) {
            await this.producer.disconnect();
            await this.consumer.disconnect();
        }
    }
}

module.exports = new KafkaService();
