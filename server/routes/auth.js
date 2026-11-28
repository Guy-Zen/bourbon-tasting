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
    user: { id: user.id, username: user.username, role: user.role,canHost:require('../participation').canHost(user) },
  });
});

router.post('/logout', requireAuth, (req, res) => {
  const token = req.headers['authorization']?.replace('Bearer ', '');
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: {...req.user,canHost:require('../participation').canHost(req.user)} });
});

const crypto = require('crypto');
router.post('/guest', async (req,res,next)=>{
 try {
 const {name='',code,host=false}=req.body;
 if(typeof host!=='boolean'||typeof name!=='string' || name.length>60 || typeof code!=='string' || !(host===true?process.env.GUEST_HOST_CODE:process.env.GUEST_CODE) || (host===true?code!==process.env.GUEST_HOST_CODE:code!==process.env.GUEST_CODE)) return res.status(403).json({error:'Invalid guest access code or name'});
 if(host===true && (!process.env.GUEST_HOST_CODE || code!==process.env.GUEST_HOST_CODE))return res.status(403).json({error:'Invalid host code'});
 const round=db.prepare("SELECT id FROM tasting_rounds WHERE status='active' ORDER BY id DESC LIMIT 1").get();
 if(!round&&!host) return res.status(409).json({error:'No active tasting'});
 const hash=await bcrypt.hash(crypto.randomBytes(32).toString('hex'),12);
 const token=uuidv4();
 const user=db.transaction(()=>{
 const count=host?db.prepare('SELECT COUNT(*) n FROM guest_hosts').get().n:db.prepare('SELECT COUNT(*) n FROM guest_profiles WHERE round_id=?').get(round.id).n;
 const used=new Set(host?[]:db.prepare('SELECT display_name FROM guest_profiles WHERE round_id=?').all(round.id).map(x=>x.display_name.toLowerCase()));
 let n=1;while(used.has(('Guest '+n).toLowerCase()))n++;
 const display=name.trim() || (host?'Guest Host':'Guest '+n);
 if(used.has(display.toLowerCase()))throw Error('Guest name already in use');
 const username=display+' ['+crypto.randomUUID()+']';
 const id=db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'taster')").run(username,hash).lastInsertRowid;
 if(host){db.prepare('INSERT INTO guest_hosts VALUES(?,?)').run(id,display)}else{db.prepare('INSERT INTO guest_profiles VALUES(?,?,?)').run(id,display,round.id);const issue=require('../participation').join(db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(round.id),{id,username});if(issue)throw Error(issue)}
 db.prepare('INSERT INTO sessions(user_id,token,expires_at) VALUES(?,?,?)').run(id,token,Math.floor(Date.now()/1000)+(host?604800:86400));
 return {id,username,displayName:display,role:'taster',canHost:host===true};
 })();
 res.json({token,user});
 } catch(e){if(e.message.startsWith('No guest seats')||e.message==='Tasting is not active'||e.message==='Guest name already in use')return res.status(409).json({error:e.message});next(e)}
});
module.exports = router;
