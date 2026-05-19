const Redis = require('ioredis');
const dotenv = require('dotenv');
dotenv.config()

let redisClient = null;
let redisAvailable = false;

const connectRedis = () => {
  redisClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    lazyConnect: true,
    retryStrategy: (times) => {
      if (times > 5) {
        console.warn('⚠️  Redis unavailable after 5 retries. Caching disabled.');
        redisAvailable = false;
        return null; // Stop retrying
      }
      return Math.min(times * 200, 2000);
    },
    reconnectOnError: (err) => {
      console.error('Redis reconnect error:', err.message);
      return true;
    },
  });

  redisClient.on('connect', () => {
    redisAvailable = true;
    console.log('✅ Redis connected');
  });

  redisClient.on('error', (err) => {
    redisAvailable = false;
    // Suppress after first log to avoid spam
  });

  redisClient.on('close', () => {
    redisAvailable = false;
  });

  redisClient.connect().catch(() => {
    redisAvailable = false;
    console.warn('⚠️  Redis not available. Running without cache.');
  });
};

const getCache = async (key) => {
  if (!redisAvailable) return null;
  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
};

const setCache = async (key, value, ttl) => {
  if (!redisAvailable) return;
  try {
    await redisClient.setex(key, ttl || parseInt(process.env.REDIS_CACHE_TTL) || 60, JSON.stringify(value));
  } catch {
    // Silent fail — cache is best-effort
  }
};

const invalidateCache = async (key) => {
  if (!redisAvailable) return;
  try {
    await redisClient.del(key);
  } catch {
    // Silent fail
  }
};

module.exports = { connectRedis, getCache, setCache, invalidateCache, isRedisAvailable: () => redisAvailable };
