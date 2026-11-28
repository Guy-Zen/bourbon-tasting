const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Submit or update a score
router.post('/', requireAuth, (req, res) => {
  const { bourbon_id, rating, notes } = req.body;

  if (!bourbon_id) return res.status(400).json({ error: 'bourbon_id required' });
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    return res.status(400).json({ error: 'Rating must be between 1 and 10' });
  }

  // Verify the bourbon exists and its round is active
  const bourbon = db.prepare(`
    SELECT b.*, r.status as round_status
    FROM bourbons b
    JOIN tasting_rounds r ON b.round_id = r.id
    WHERE b.id = ?
  `).get(bourbon_id);

  if (!bourbon) return res.status(404).json({ error: 'Bourbon not found' });
  if (bourbon.round_status !== 'active') {
    return res.status(400).json({ error: 'Round is not active — scoring is closed' });
  }

  if(notes!=null&&typeof notes!=='string')return res.status(400).json({error:'Invalid notes'});
  const issue=require('../participation').join(db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(bourbon.round_id),req.user);
  if(issue)return res.status(409).json({error:issue});
  // Upsert score
  db.prepare(`
    INSERT INTO scores (bourbon_id, user_id, rating, notes, submitted_at)
    VALUES (?, ?, ?, ?, unixepoch())
    ON CONFLICT(bourbon_id, user_id) DO UPDATE SET
      rating = excluded.rating,
      notes = excluded.notes,
      submitted_at = unixepoch()
  `).run(bourbon_id, req.user.id, Math.round(rating), notes?.trim() || null);

  const score = db.prepare('SELECT * FROM scores WHERE bourbon_id = ? AND user_id = ?').get(
    bourbon_id, req.user.id
  );
  res.json(score);
});

// Get my scores for a round
router.get('/my/:roundId', requireAuth, (req, res) => {
  const scores = db.prepare(`
    SELECT s.*, b.anonymous_label, CASE WHEN r.status = 'revealed' THEN b.real_name ELSE NULL END AS real_name
    FROM scores s
    JOIN bourbons b ON s.bourbon_id = b.id
    JOIN tasting_rounds r ON r.id = b.round_id
    WHERE b.round_id = ? AND s.user_id = ?
  `).all(req.params.roundId, req.user.id);

  res.json(scores);
});

module.exports = router;
