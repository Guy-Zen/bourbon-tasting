const db=require('./db');
const members=["Aftertaste Analyst","Liquor Luminary","Bourbon Barometer","Jigger Juggernaut"];
function kind(user){return members.includes(user.username)?'member':'guest'}
function isHost(user,round){return !!round&&(user.role==='organizer'||round.host_id===user.id)}
function canHost(user){return user.role==='organizer'||kind(user)==='member'||!!db.prepare('SELECT 1 FROM guest_hosts WHERE user_id=?').get(user.id)}
function join(round,user){
 if(!round||round.status!=='active')return 'Tasting is not active';
 if(round.host_id===user.id&&!round.host_tastes)return 'Host is not tasting';
 const g=db.prepare('SELECT round_id FROM guest_profiles WHERE user_id=?').get(user.id);
 if(g&&g.round_id!==round.id)return 'Guest belongs to another event';
 if(db.prepare('SELECT 1 FROM attendance WHERE round_id=? AND user_id=?').get(round.id,user.id))return null;
 if(!module.exports.canRead(user,round))return 'Event access required';
 const k=kind(user),limit=k==='member'?round.member_limit:round.guest_limit;
 if(db.prepare('SELECT COUNT(*) n FROM attendance WHERE round_id=? AND kind=?').get(round.id,k).n>=limit)return 'No '+k+' seats remaining';
 db.prepare('INSERT INTO attendance VALUES(?,?,?)').run(round.id,user.id,k);return null;
}
module.exports={kind,isHost,canHost,join};

module.exports.canRead=function(user,round){
 if(!round)return false;
 if(user.role==='organizer'||round.host_id===user.id)return true;
 if(db.prepare('SELECT 1 FROM attendance WHERE round_id=? AND user_id=?').get(round.id,user.id))return true;
 return round.status==='active'&&(module.exports.kind(user)==='member'||!!db.prepare('SELECT 1 FROM guest_profiles WHERE user_id=? AND round_id=?').get(user.id,round.id));
};
