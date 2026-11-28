const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cask-test-'));process.env.DB_PATH=path.join(dir,'test.sqlite');process.env.NODE_ENV='test';
const db=require('../db'),app=require('../index'),p=require('../participation');
const insert=db.prepare('INSERT INTO users(username,password_hash,role) VALUES(?,?,?)');
function user(name,role='taster'){const id=Number(insert.run(name,'unused',role).lastInsertRowid);db.prepare('INSERT INTO sessions(user_id,token,expires_at) VALUES(?,?,?)').run(id,'test-'+id,Math.floor(Date.now()/1000)+3600);return{id,username:name,role}}
test('HTTP event lifecycle, authorization, capacity, bracket and export',async()=>{
 const host=user('Aftertaste Analyst'),other=user('Liquor Luminary'),guest=user('Guest outside');
 const server=app.listen(0);await new Promise(r=>server.once('listening',r));
 const call=async(u,url,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+url,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer test-'+u.id,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:r.headers.get('content-type')?.includes('json')?await r.json():await r.arrayBuffer()}};
 try{
 assert.equal((await call(guest,'rounds',{name:'unauthorized'})).status,403);
 assert.equal((await call(host,'rounds',{name:'bad',member_limit:5})).status,400);
 const r=await call(host,'rounds',{name:'test',member_limit:1,guest_limit:0});assert.equal(r.status,201);const id=r.data.id;
 const a=await call(host,'rounds/'+id+'/bourbons',{real_name:'A'}),b=await call(host,'rounds/'+id+'/bourbons',{real_name:'B'});assert.equal(a.status,201);assert.equal(b.status,201);
 assert.equal((await call(other,'rounds/'+id+'/activate',{})).status,403);
 assert.equal((await call(host,'rounds/'+id+'/activate',{})).status,200);
 const blind=await call(other,'rounds/active');assert.equal(blind.data.bourbons[0].real_name,undefined);
 assert.equal((await call(other,'scores',{bourbon_id:a.data.id,rating:8})).status,409);
 assert.equal((await call(host,'scores',{bourbon_id:a.data.id,rating:8})).status,200);
 assert.equal((await call(host,'v2/bracket/'+id+'/start',{})).status,200);
 assert.equal((await call(host,'v2/bracket/'+id+'/advance',{})).status,409);
 const mid=db.prepare('SELECT id FROM matchups WHERE round_id=?').get(id).id;
 assert.equal((await call(host,'v2/vote/'+mid,{choice:'A'})).status,200);
 assert.equal((await call(host,'v2/bracket/'+id+'/advance',{})).status,200);
 assert.equal((await call(host,'v2/vote/'+mid,{choice:'B'})).status,409);
 assert.equal((await call(host,'rounds/'+id+'/reveal',{})).status,200);
 assert.equal((await call(guest,'rounds/'+id+'/results')).status,403);
 assert.equal((await call(other,'v2/event/'+id+'/export.xlsx')).status,403);
 assert.equal((await call(host,'v2/event/'+id+'/export.xlsx')).status,200);
 assert.equal((await call(host,'v2/champions')).data.live[0].whiskey,'A');
 }finally{await new Promise(r=>server.close(r))}
});
test('palate requires overlap',()=>{const {palate}=require('../analytics');assert.equal(palate([{user_id:1,participant:'A',whiskey:'X',rating:8}])[0].cells[0].agreement,null)});
