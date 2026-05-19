const express = require('express');
const router = express.Router();
const { getFeeds, createFeed, getFeedById } = require('../controllers/feedController');

// GET /feed — list all feeds (Redis cached)
router.get('/', getFeeds);

// POST /feed — create a new feed (invalidates cache + emits socket event)
router.post('/', createFeed);

// GET /feed/:id — single feed detail
router.get('/:id', getFeedById);

module.exports = router;
