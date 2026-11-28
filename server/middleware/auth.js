const db = require('../db');

function requireAuth(req, res, next) {
  const token = req.headers['authorization']?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  const session = db.prepare(`
    SELECT s.*, u.id as userId, u.username, u.role
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ? AND s.expires_at > unixepoch()
  `).get(token);

  if (!session) return res.status(401).json({ error: 'Invalid or expired session' });

  req.user = {
    id: session.userId,
    username: session.username,
    displayName: db.prepare('SELECT display_name FROM guest_profiles WHERE user_id=?').get(session.userId)?.display_name || db.prepare('SELECT display_name FROM guest_hosts WHERE user_id=?').get(session.userId)?.display_name || session.username,
    role: session.role,
  };
  next();
}

function requireOrganizer(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'organizer') {
      return res.status(403).json({ error: 'Organizer access required' });
    }
    next();
  });
}

function requireHost(req,res,next){
 requireAuth(req,res,()=>{
 const r=db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(req.params.id||req.params.round);
 if(!require('../participation').isHost(req.user,r))return res.status(403).json({error:'Event host access required'});
 next();
 });
}
module.exports = { requireAuth, requireOrganizer, requireHost };
