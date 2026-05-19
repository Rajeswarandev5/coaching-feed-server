const Feed = require('../models/Feed');
const { getCache, setCache, invalidateCache, isRedisAvailable } = require('../config/redis');

const FEED_CACHE_KEY = 'feeds:all';
const CACHE_TTL = parseInt(process.env.REDIS_CACHE_TTL) || 60;

/**
 * GET /feed
 * Returns all feeds, newest first.
 * Serves from Redis cache when available; falls back to DB.
 */
const getFeeds = async (req, res) => {
  try {
    // 1. Try cache first
    const cached = await getCache(FEED_CACHE_KEY);
    if (cached) {
      return res.json({
        success: true,
        source: 'cache',
        count: cached.length,
        data: cached,
      });
    }

    // 2. Cache miss — query DB
    const { category, limit = 50, page = 1 } = req.query;
    const filter = category ? { category } : {};
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const feeds = await Feed.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    // 3. Populate cache (best-effort)
    await setCache(FEED_CACHE_KEY, feeds, CACHE_TTL);

    return res.json({
      success: true,
      source: 'db',
      cacheEnabled: isRedisAvailable(),
      count: feeds.length,
      data: feeds,
    });
  } catch (err) {
    console.error('[getFeeds] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch feeds', error: err.message });
  }
};

/**
 * POST /feed
 * Creates a new feed item, invalidates cache, and emits a socket event.
 */
const createFeed = async (req, res) => {
  try {
    const { title, content, author, category, tags } = req.body;

    // Validation
    if (!title || !content || !author) {
      return res.status(400).json({
        success: false,
        message: 'title, content, and author are required fields',
      });
    }

    const feed = await Feed.create({ title, content, author, category, tags });

    // Invalidate cache so next GET fetches fresh data
    await invalidateCache(FEED_CACHE_KEY);

    // Emit realtime event to all connected clients
    const io = req.app.get('io');
    if (io) {
      io.emit('new_feed', feed.toJSON());
    }

    return res.status(201).json({
      success: true,
      message: 'Feed created successfully',
      data: feed,
    });
  } catch (err) {
    console.error('[createFeed] Error:', err.message);

    // Mongoose validation errors
    if (err.name === 'ValidationError') {
      const errors = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: 'Validation failed', errors });
    }

    return res.status(500).json({ success: false, message: 'Failed to create feed', error: err.message });
  }
};

/**
 * GET /feed/:id
 * Single feed item (no cache — used for detail views)
 */
const getFeedById = async (req, res) => {
  try {
    const feed = await Feed.findById(req.params.id).lean();
    if (!feed) return res.status(404).json({ success: false, message: 'Feed not found' });
    return res.json({ success: true, data: feed });
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid feed ID' });
    }
    return res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
};

module.exports = { getFeeds, createFeed, getFeedById };
