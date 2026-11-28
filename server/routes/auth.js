const express = require('express');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// 30-day session expiry
const SESSION_TTL = 60 * 60 * 24 * 30;

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || Buffer.byteLength(password)>72) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return res.status(401).json({ error: 'Invalid credentials' });

  // Clean up old sessions for this user
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

  const token = uuidv4();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL;
  db.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').run(
    user.id, token, expiresAt
  );

  res.json({
    token,
    user: { id: user.id, username: user.username, role: user.role },
  });
});

router.post('/logout', requireAuth, (req, res) => {
  const token = req.headers['authorization']?.replace('Bearer ', '');
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

const crypto = require('crypto');
router.post('/guest', async (req,res,next)=>{
 try {
 const {name='',code}=req.body;
 if(typeof name!=='string' || name.length>60 || typeof code!=='string' || !process.env.GUEST_CODE || code!==process.env.GUEST_CODE) return res.status(403).json({error:'Invalid guest access code or name'});
 const round=db.prepare("SELECT id FROM tasting_rounds WHERE status='active' ORDER BY id DESC LIMIT 1").get();
 if(!round) return res.status(409).json({error:'No active tasting'});
 const hash=await bcrypt.hash(crypto.randomBytes(32).toString('hex'),12);
 const token=uuidv4();
 const user=db.transaction(()=>{
 const count=db.prepare('SELECT COUNT(*) n FROM guest_profiles WHERE round_id=?').get(round.id).n;
 const display=name.trim() || 'Guest '+(count+1);
 const username=display+' ['+crypto.randomUUID()+']';
 const id=db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'taster')").run(username,hash).lastInsertRowid;
 db.prepare('INSERT INTO guest_profiles VALUES(?,?,?)').run(id,display,round.id);
 db.prepare('INSERT INTO sessions(user_id,token,expires_at) VALUES(?,?,?)').run(id,token,Math.floor(Date.now()/1000)+86400);
 return {id,username:display,role:'taster'};
 })();
 res.json({token,user});
 } catch(e){next(e)}
});
module.exports = router;
