const express = require('express');
const db = require('../db');
const { requireAuth, requireOrganizer } = require('../middleware/auth');

const router = express.Router();

// Create a new round (organizer only)
router.post('/', requireOrganizer, (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Round name required' });

  const result = db.prepare(
    "INSERT INTO tasting_rounds (name, status) VALUES (?, 'setup')"
  ).run(name.trim());

  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(round);
});

// Get active round (any authenticated user)
router.get('/active', requireAuth, (req, res) => {
  const round = db.prepare(
    "SELECT * FROM tasting_rounds WHERE status IN ('active', 'revealed') ORDER BY CASE WHEN status='active' THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT 1"
  ).get();

  if (!round) return res.json({ round: null });

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);

  // Tasters only see anonymous labels (unless revealed)
  const sanitizedBourbons = bourbons.map(b => {
    if (req.user.role === 'organizer' || round.status === 'revealed') {
      return b;
    }
    return { id: b.id, round_id: b.round_id, anonymous_label: b.anonymous_label };
  });

  res.json({ round, bourbons: sanitizedBourbons });
});

// Get all rounds (organizer only)
router.get('/', requireOrganizer, (req, res) => {
  const rounds = db.prepare('SELECT * FROM tasting_rounds ORDER BY created_at DESC').all();
  res.json(rounds);
});

// Get a specific round (organizer only — for setup view)
router.get('/:id', requireOrganizer, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);
  res.json({ round, bourbons });
});

// Activate a round (organizer only)
router.post('/:id/activate', requireOrganizer, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });
  if (round.status !== 'setup') return res.status(400).json({ error: 'Round is not in setup status' });

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);
  if (bourbons.length < 2) return res.status(400).json({ error: 'Add at least 2 bourbons before activating' });

  // Deactivate any other active rounds
  if(db.prepare("SELECT id FROM tasting_rounds WHERE status='active'").get()) return res.status(409).json({error:'Reveal the active round first'});

  db.prepare("UPDATE tasting_rounds SET status = 'active' WHERE id = ?").run(round.id);
  const updated = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(round.id);
  res.json(updated);
});

// Reveal results (organizer only)
router.post('/:id/reveal', requireOrganizer, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });
  if (round.status !== 'active') return res.status(400).json({ error: 'Round must be active to reveal' });

  db.prepare("UPDATE tasting_rounds SET status = 'revealed' WHERE id = ?").run(round.id);
  const updated = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(round.id);
  res.json(updated);
});

// Get results for a round
router.get('/:id/results', requireAuth, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });

  // Only organizer can see results before reveal
  if (round.status !== 'revealed' && req.user.role !== 'organizer') {
    return res.status(403).json({ error: 'Results not yet revealed' });
  }

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);

  const results = bourbons.map(bourbon => {
    const scores = db.prepare(`
      SELECT s.rating, s.notes, COALESCE(g.display_name,u.username) AS username
      FROM scores s
      JOIN users u ON s.user_id = u.id LEFT JOIN guest_profiles g ON g.user_id=u.id
      WHERE s.bourbon_id = ?
    `).all(bourbon.id);

    const avgRating = scores.length > 0
      ? scores.reduce((sum, s) => sum + s.rating, 0) / scores.length
      : null;

    // Tasters see aggregate only, organizer sees individual scores
    if (req.user.role === 'taster') {
      return {
        id: bourbon.id,
        anonymous_label: bourbon.anonymous_label,
        real_name: bourbon.real_name,
        avg_rating: avgRating ? Math.round(avgRating * 10) / 10 : null,
        score_count: scores.length,
      };
    }

    return {
      id: bourbon.id,
      anonymous_label: bourbon.anonymous_label,
      real_name: bourbon.real_name,
      avg_rating: avgRating ? Math.round(avgRating * 10) / 10 : null,
      score_count: scores.length,
      scores,
    };
  });

  // Sort by average rating descending
  results.sort((a, b) => (b.avg_rating ?? -1) - (a.avg_rating ?? -1));

  res.json({ round, results });
});

// Get scoring progress (organizer only)
router.get('/:id/progress', requireOrganizer, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);
  const tasters = db.prepare("SELECT id, username FROM users WHERE role = 'taster'").all();

  const progress = tasters.map(taster => {
    const submittedCount = db.prepare(`
      SELECT COUNT(*) as count FROM scores s
      JOIN bourbons b ON s.bourbon_id = b.id
      WHERE b.round_id = ? AND s.user_id = ?
    `).get(round.id, taster.id).count;

    return {
      username: taster.username,
      submitted: submittedCount,
      total: bourbons.length,
      complete: submittedCount === bourbons.length && bourbons.length > 0,
    };
  });

  res.json({ progress, bourbon_count: bourbons.length });
});

module.exports = router;
