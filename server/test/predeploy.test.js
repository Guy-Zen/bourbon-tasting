const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path'),bcrypt=require('bcrypt');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cask-predeploy-'));process.env.DB_PATH=path.join(dir,'live.sqlite');process.env.NODE_ENV='test';process.env.GUEST_CODE='test-guest-code-long';process.env.GUEST_HOST_CODE='test-host-code-long';
const db=require('../db'),app=require('../index');
test('12 seats, real authentication, solo guest host, privacy and persistence',async()=>{
 const founders=['Aftertaste Analyst','Liquor Luminary','Bourbon Barometer','Jigger Juggernaut'];
 const password='test-password-long';const hash=await bcrypt.hash(password,4);
 for(const n of founders)db.prepare("INSERT INTO users(username,password_hash,role) VALUES(?,?,'taster')").run(n,hash);
 const server=app.listen(0);await new Promise(r=>server.once('listening',r));
 const call=async(url,token,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+url,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()}};
 try{
 assert.equal((await call('me')).status,401);
 assert.equal((await call('login',null,{username:founders[0],password:'wrong'})).status,401);
 const tokens=[];for(const username of founders){const r=await call('login',null,{username,password});assert.equal(r.status,200);tokens.push(r.data.token)}
 const host=tokens[0];const e=await call('rounds',host,{name:'Full event',member_limit:4,guest_limit:8});assert.equal(e.status,201);const id=e.data.id;
 const w=await call('rounds/'+id+'/bourbons',host,{real_name:'Whiskey X'});assert.equal(w.status,201);
 assert.equal((await call('rounds/'+id+'/activate',host,{})).status,200);
 const guests=[];for(let i=0;i<8;i++){const g=await call('guest',null,{code:process.env.GUEST_CODE});assert.equal(g.status,200);guests.push(g.data.token)}
 assert.equal((await call('guest',null,{code:process.env.GUEST_CODE})).status,409);
 for(const t of [...tokens,...guests])assert.equal((await call('scores',t,{bourbon_id:w.data.id,rating:8})).status,200);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM attendance WHERE round_id=?').get(id).n,12);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM scores WHERE bourbon_id=?').get(w.data.id).n,12);
 assert.equal((await call('rounds/'+id+'/reveal',host,{})).status,200);
 assert.equal((await call('historical',guests[0])).status,404);
 assert.equal((await call('v2/historical',guests[0])).status,403);
 const gh=await call('guest',null,{host:true,code:process.env.GUEST_HOST_CODE,name:'Solo host'});assert.equal(gh.status,200);
 const gt=gh.data.token;
 assert.equal((await call('rounds/'+id+'/results',gt)).status,403);
 const solo=await call('rounds',gt,{name:'Guest solo',member_limit:0,guest_limit:1,host_tastes:true});assert.equal(solo.status,201);
 const sid=solo.data.id;const sw=await call('rounds/'+sid+'/bourbons',gt,{real_name:'Solo whiskey'});
 assert.equal((await call('rounds/'+sid+'/activate',gt,{})).status,200);
 assert.equal((await call('scores',gt,{bourbon_id:sw.data.id,rating:9})).status,200);
 assert.equal((await call('scores',guests[0],{bourbon_id:sw.data.id,rating:9})).status,409);
 assert.equal((await call('rounds/'+sid+'/reveal',gt,{})).status,200);
 assert.equal((await call('v2/history',gt)).data.rounds.length,1);
 await db.backup(path.join(dir,'verified.sqlite'));
 const Database=require('better-sqlite3'),copy=new Database(path.join(dir,'verified.sqlite'),{readonly:true});
 assert.equal(copy.prepare('SELECT COUNT(*) n FROM scores').get().n,13);assert.equal(copy.pragma('integrity_check',{simple:true}),'ok');copy.close();
 const reopened=new Database(process.env.DB_PATH,{readonly:true});assert.equal(reopened.prepare('SELECT COUNT(*) n FROM attendance').get().n,13);reopened.close();
 assert.equal((await call('logout',gt,{})).status,200);assert.equal((await call('me',gt)).status,401);
 }finally{await new Promise(r=>server.close(r))}
});
