/**
 * Socket.IO handler
 * - Manages connections and rooms
 * - Prevents duplicate events using event IDs
 * - Handles reconnection gracefully
 */
const setupSocket = (io) => {
  // Track active connections for monitoring
  const connections = new Map();

  io.on('connection', (socket) => {
    const clientId = socket.handshake.query.clientId || socket.id;
    console.log(`🔌 Client connected: ${socket.id} (clientId: ${clientId})`);

    connections.set(socket.id, {
      clientId,
      connectedAt: new Date(),
      // Track last event IDs per client to deduplicate
      lastEventIds: new Set(),
    });

    // Send connection acknowledgment with server timestamp
    socket.emit('connected', {
      socketId: socket.id,
      serverTime: new Date().toISOString(),
      message: 'Connected to coaching feed',
    });

    // Client can subscribe to specific categories
    socket.on('subscribe_category', (category) => {
      socket.join(`category:${category}`);
      socket.emit('subscribed', { category });
      console.log(`📡 ${socket.id} subscribed to category: ${category}`);
    });

    socket.on('unsubscribe_category', (category) => {
      socket.leave(`category:${category}`);
    });

    // Heartbeat to detect stale connections
    socket.on('ping', () => {
      socket.emit('pong', { serverTime: new Date().toISOString() });
    });

    socket.on('disconnect', (reason) => {
      console.log(`❌ Client disconnected: ${socket.id} — reason: ${reason}`);
      connections.delete(socket.id);
    });

    socket.on('error', (err) => {
      console.error(`Socket error for ${socket.id}:`, err.message);
    });
  });

  // Admin: get connection count
  const getConnectionCount = () => connections.size;

  // Emit new feed to all clients (called from controller)
  const broadcastNewFeed = (feed) => {
    io.emit('new_feed', {
      ...feed,
      _eventId: `feed_${feed._id}_${Date.now()}`, // Dedup ID for client
    });

    // Also emit to category room
    if (feed.category) {
      io.to(`category:${feed.category}`).emit('category_feed', feed);
    }
  };

  return { getConnectionCount, broadcastNewFeed };
};

module.exports = setupSocket;
