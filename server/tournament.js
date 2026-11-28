const db=require('./db');
function makeStage(id,stage,ids){
 for(let i=0;i<ids.length;i+=2){
 const a=ids[i],b=ids[i+1]??null;
 let mid=null;
 if(b!==null){db.prepare('INSERT OR IGNORE INTO matchups(round_id,a,b) VALUES(?,?,?)').run(id,Math.min(a,b),Math.max(a,b));mid=db.prepare('SELECT id FROM matchups WHERE round_id=? AND a=? AND b=?').get(id,Math.min(a,b),Math.max(a,b)).id}
 db.prepare('INSERT INTO bracket_games VALUES(?,?,?,?,?,?,?)').run(id,stage,i/2,a,b,mid,b===null?a:null);
 }
}
function start(id){
 return db.transaction(()=>{
 if(db.prepare('SELECT 1 FROM tournaments WHERE round_id=?').get(id))throw Error('Bracket already exists');
 const ids=db.prepare('SELECT id FROM bourbons WHERE round_id=? ORDER BY id').all(id).map(x=>x.id);
 if(ids.length<2||ids.length>8)throw Error('Choose 2–8 whiskeys');
 db.prepare('INSERT INTO tournaments(round_id) VALUES(?)').run(id);makeStage(id,1,ids);
 })();
}
function advance(id){
 return db.transaction(()=>{
 const t=db.prepare('SELECT * FROM tournaments WHERE round_id=?').get(id);
 if(!t||t.champion_id)throw Error('No unfinished bracket');
 const games=db.prepare('SELECT * FROM bracket_games WHERE round_id=? AND stage=? ORDER BY slot').all(id,t.stage);
 const winners=[];
 for(const g of games){
 if(g.winner_id){winners.push(g.winner_id);continue}
 const m=db.prepare('SELECT * FROM matchups WHERE id=?').get(g.matchup_id);
 const votes=db.prepare('SELECT choice FROM votes WHERE matchup_id=?').all(m.id);
 const a=votes.filter(v=>v.choice==='A').length,b=votes.filter(v=>v.choice==='B').length;
 if(!votes.length||a===b)throw Error('Every matchup needs a decisive vote; ties must be resolved by tasters before advancement');
 const winner=a>b?m.a:m.b;winners.push(winner);
 db.prepare('UPDATE bracket_games SET winner_id=? WHERE matchup_id=?').run(winner,m.id);
 }
 if(winners.length===1)db.prepare('UPDATE tournaments SET champion_id=? WHERE round_id=?').run(winners[0],id);
 else{makeStage(id,t.stage+1,winners);db.prepare('UPDATE tournaments SET stage=stage+1 WHERE round_id=?').run(id)}
 })();
}
module.exports={start,advance};
