const express = require('express');
const db = require('../db');
const { requireAuth, requireHost } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

// Add a bourbon to a round (organizer only)
router.post('/', requireHost, (req, res) => {
  const { real_name } = req.body;
  if (typeof real_name!=='string'||!real_name.trim()||real_name.length>150) return res.status(400).json({ error: 'Bourbon name required' });

  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });
  if (round.status !== 'setup') return res.status(400).json({ error: 'Cannot add bourbons after round is activated' });

  const existing = db.prepare('SELECT * FROM bourbons WHERE round_id = ?').all(round.id);
  if (existing.length >= 8) return res.status(400).json({ error: 'Maximum 8 bourbons per round' });

  // Check for duplicate
  const duplicate = existing.find(b => b.real_name.toLowerCase() === real_name.trim().toLowerCase());
  if (duplicate) return res.status(400).json({ error: 'This bourbon is already in the round' });

  const anonymous_label = `Bourbon ${LABELS[existing.length]}`;

  const result = db.prepare(
    'INSERT INTO bourbons (round_id, real_name, anonymous_label) VALUES (?, ?, ?)'
  ).run(round.id, real_name.trim(), anonymous_label);

  const bourbon = db.prepare('SELECT * FROM bourbons WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(bourbon);
});

// Remove a bourbon from a round (organizer only, setup only)
router.delete('/:bourbonId', requireHost, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });
  if (round.status !== 'setup') return res.status(400).json({ error: 'Cannot remove bourbons after round is activated' });

  const bourbon = db.prepare('SELECT * FROM bourbons WHERE id = ? AND round_id = ?').get(
    req.params.bourbonId, round.id
  );
  if (!bourbon) return res.status(404).json({ error: 'Bourbon not found' });

  db.prepare('DELETE FROM bourbons WHERE id = ?').run(bourbon.id);

  // Re-assign labels to keep them sequential
  const remaining = db.prepare('SELECT * FROM bourbons WHERE round_id = ? ORDER BY id ASC').all(round.id);
  remaining.forEach((b, i) => {
    db.prepare('UPDATE bourbons SET anonymous_label = ? WHERE id = ?').run(`Bourbon ${LABELS[i]}`, b.id);
  });

  res.json({ ok: true });
});

// Get bourbons for a round
router.get('/', requireAuth, (req, res) => {
  const round = db.prepare('SELECT * FROM tasting_rounds WHERE id = ?').get(req.params.id);
  if (!round) return res.status(404).json({ error: 'Round not found' });

  const bourbons = db.prepare('SELECT * FROM bourbons WHERE round_id = ? ORDER BY id ASC').all(round.id);

  if(!require('../participation').canRead(req.user,round))return res.status(403).json({error:'Event access required'});
  // Tasters only see anonymous labels (unless revealed)
  if (!require('../participation').isHost(req.user,round) && round.status !== 'revealed') {
    return res.json(bourbons.map(b => ({
      id: b.id,
      round_id: b.round_id,
      anonymous_label: b.anonymous_label,
    })));
  }

  res.json(bourbons);
});

module.exports = router;
