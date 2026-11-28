const express=require('express');
const ExcelJS=require('exceljs');
const db=require('../db');
const {requireAuth,requireOrganizer,requireHost}=require('../middleware/auth');
const router=express.Router();
const names=["Aftertaste Analyst","Liquor Luminary","Bourbon Barometer","Jigger Juggernaut"];
const scoreSQL=`SELECT s.id,s.user_id,COALESCE(g.display_name,u.username) participant,b.real_name whiskey,b.round_id,s.rating,s.notes,s.submitted_at FROM scores s JOIN users u ON u.id=s.user_id LEFT JOIN guest_profiles g ON g.user_id=u.id JOIN bourbons b ON b.id=s.bourbon_id JOIN tasting_rounds r ON r.id=b.round_id WHERE r.status='revealed'`;
router.get('/history',requireAuth,(req,res)=>{
 const allowed=new Set(db.prepare('SELECT * FROM tasting_rounds').all().filter(r=>require('../participation').canRead(req.user,r)).map(r=>r.id));
 const scores=db.prepare(scoreSQL).all().filter(s=>allowed.has(s.round_id));
 const favorites=db.prepare(`SELECT COALESCE(g.display_name,u.username) participant,s.user_id,b.real_name whiskey,ROUND(AVG(s.rating),2) average,COUNT(*) tastings FROM scores s JOIN users u ON u.id=s.user_id LEFT JOIN guest_profiles g ON g.user_id=u.id JOIN bourbons b ON b.id=s.bourbon_id JOIN tasting_rounds r ON r.id=b.round_id WHERE r.status='revealed' GROUP BY s.user_id,lower(trim(b.real_name)) ORDER BY average DESC`).all();
 res.json({scores,favorites:favorites.filter(s=>s.user_id===req.user.id||req.user.role==='organizer'),rounds:db.prepare("SELECT * FROM tasting_rounds WHERE status='revealed' ORDER BY id DESC").all().filter(r=>allowed.has(r.id))});
});
router.post('/matchups/:round',requireHost,(req,res)=>{
 const r=db.prepare("SELECT id FROM tasting_rounds WHERE id=? AND status='active'").get(req.params.round);
 if(!r)return res.status(409).json({error:'Round not active'});
 const a=Number(req.body.a),b=Number(req.body.b);
 if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||db.prepare('SELECT COUNT(*) n FROM bourbons WHERE round_id=? AND id IN (?,?)').get(r.id,a,b).n!==2)return res.status(400).json({error:'Choose two distinct samples'});
 db.prepare('INSERT OR IGNORE INTO matchups(round_id,a,b) VALUES(?,?,?)').run(r.id,Math.min(a,b),Math.max(a,b));
 res.json({ok:true});
});
router.get('/matchups',requireAuth,(req,res)=>{
 res.json(db.prepare(`SELECT m.id,m.round_id,a.anonymous_label A,b.anonymous_label B,CASE WHEN r.status='revealed' OR ?='organizer' THEN a.real_name END nameA,CASE WHEN r.status='revealed' OR ?='organizer' THEN b.real_name END nameB,r.status,v.choice my_vote FROM matchups m JOIN bourbons a ON a.id=m.a JOIN bourbons b ON b.id=m.b JOIN tasting_rounds r ON r.id=m.round_id LEFT JOIN votes v ON v.matchup_id=m.id AND v.user_id=? WHERE r.status IN ('active','revealed') ORDER BY m.id DESC`).all(req.user.role,req.user.role,req.user.id).filter(m=>require('../participation').canRead(req.user,db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(m.round_id))));
});
router.post('/vote/:id',requireAuth,(req,res)=>{

 const m=db.prepare("SELECT m.* FROM matchups m JOIN tasting_rounds r ON r.id=m.round_id WHERE m.id=? AND r.status='active'").get(req.params.id);
 if(!m)return res.status(409).json({error:'Voting closed'});
 const g=db.prepare('SELECT round_id FROM guest_profiles WHERE user_id=?').get(req.user.id);
 if(g&&g.round_id!==m.round_id)return res.status(403).json({error:'Guest access belongs to another event'});
 if(!['A','B','tie'].includes(req.body.choice))return res.status(400).json({error:'Invalid choice'});
 const issue=require('../participation').join(db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(m.round_id),req.user);if(issue)return res.status(409).json({error:issue});
 db.prepare('INSERT INTO votes(matchup_id,user_id,choice) VALUES(?,?,?) ON CONFLICT(matchup_id,user_id) DO UPDATE SET choice=excluded.choice,submitted_at=unixepoch()').run(m.id,req.user.id,req.body.choice);
 res.json({ok:true});
});
const voteSQL=`SELECT v.*,COALESCE(g.display_name,u.username) participant,m.round_id,a.real_name whiskey_a,b.real_name whiskey_b FROM votes v JOIN users u ON u.id=v.user_id LEFT JOIN guest_profiles g ON g.user_id=u.id JOIN matchups m ON m.id=v.matchup_id JOIN bourbons a ON a.id=m.a JOIN bourbons b ON b.id=m.b JOIN tasting_rounds r ON r.id=m.round_id WHERE r.status='revealed'`;
router.get('/votes',requireAuth,(req,res)=>res.json(db.prepare(voteSQL).all().filter(v=>require('../participation').canRead(req.user,db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(v.round_id)))));
router.get('/export.xlsx',requireOrganizer,async(req,res,next)=>{
 try{
 const wb=new ExcelJS.Workbook();
 const datasets=db.transaction(()=>[
 ['Events',db.prepare('SELECT * FROM tasting_rounds').all()],
 ['Whiskey entries',db.prepare('SELECT * FROM bourbons').all()],
 ['Participants',db.prepare('SELECT u.id,COALESCE(g.display_name,u.username) participant,u.role,g.round_id guest_round FROM users u LEFT JOIN guest_profiles g ON g.user_id=u.id').all()],
 ['Attendance',db.prepare('SELECT * FROM attendance').all()],
 ['Scores',db.prepare('SELECT * FROM scores').all()],
 ['Matchups',db.prepare('SELECT * FROM matchups').all()],
 ['Votes',db.prepare('SELECT * FROM votes').all()]
 ])();
 for(const [name,rows] of datasets){
 const sheet=wb.addWorksheet(name);
 if(rows.length){sheet.columns=Object.keys(rows[0]).map(key=>({header:key,key,width:24}));sheet.addRows(rows);sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];}
 }
 const buffer=await wb.xlsx.writeBuffer();
 res.set('Cache-Control','no-store');res.attachment('Cask_Crusaders_'+new Date().toISOString().slice(0,10)+'.xlsx');res.send(Buffer.from(buffer));
 }catch(e){next(e)}
});
router.get('/historical',requireAuth,(req,res)=>{
 if(req.user.role!=='organizer'&&require('../participation').kind(req.user)!=='member')return res.status(403).json({error:'Club records only'});
 res.json(require('../historical'));
});
router.get('/rankings',requireAuth,(req,res)=>{
 const all=db.prepare(voteSQL).all().filter(v=>require('../participation').canRead(req.user,db.prepare('SELECT * FROM tasting_rounds WHERE id=?').get(v.round_id)));
 const rankFor=filter=>{
 const grouped=new Map();
 for(const v of all.filter(filter)){
 if(!grouped.has(v.matchup_id))grouped.set(v.matchup_id,{a:v.whiskey_a,b:v.whiskey_b,total:0,n:0});
 const m=grouped.get(v.matchup_id);m.total+=v.choice==='A'?1:v.choice==='tie'?.5:0;m.n++;
 }
 return require('../elo').rank([...grouped.entries()].sort((a,b)=>a[0]-b[0]).map(([,m])=>({...m,result:m.total*2===m.n?.5:m.total*2>m.n?1:0})));
 };
 return res.json({combined:rankFor(()=>true),members:rankFor(v=>names.includes(v.participant)),guests:rankFor(v=>!names.includes(v.participant)),personal:rankFor(v=>v.user_id===req.user.id)});
});
module.exports=router;
