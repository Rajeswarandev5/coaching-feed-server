require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const createApp = require('./app');
const connectDB = require('./config/db');
const { connectRedis } = require('./config/redis');
const setupSocket = require('./socket/socketHandler');

const PORT = process.env.PORT || 4000;

const bootstrap = async () => {
  // 1. Connect to MongoDB
  await connectDB();

  // 2. Connect to Redis (non-blocking — app works without it)
  connectRedis();

  // 3. Create Express app
  const app = createApp();

  // 4. Wrap in HTTP server for Socket.IO
  const server = http.createServer(app);

  // 5. Attach Socket.IO
  const io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    // Reconnection settings for reliability
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'], // Fallback to polling if WS fails
  });

  // 6. Expose io to controllers via app
  app.set('io', io);

  // 7. Setup socket event handlers
  setupSocket(io);

  // 8. Start listening
  server.listen(PORT, () => {
    console.log(`\n🚀 Coaching Feed Server running on http://localhost:${PORT}`);
    console.log(`📡 Socket.IO ready for connections`);
    console.log(`🔗 API: GET/POST http://localhost:${PORT}/feed`);
    console.log(`💚 Health: http://localhost:${PORT}/health\n`);
  });

  // Graceful shutdown
  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    io.close();
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
    // Force exit if not done in 10s
    setTimeout(() => process.exit(1), 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
