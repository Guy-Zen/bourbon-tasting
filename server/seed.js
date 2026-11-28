const bcrypt = require('bcrypt');
const db = require('./db');
const names = ["Aftertaste Analyst","Liquor Luminary","Bourbon Barometer","Jigger Juggernaut"];
module.exports = async function seed() {
  const accounts = [['organizer','ORGANIZER_PASSWORD','organizer'], ...names.map((n,i)=>[n,'MEMBER_'+(i+1)+'_PASSWORD','taster'])];
  if(process.env.NODE_ENV==='production'){
 const codes=['GUEST_CODE','GUEST_HOST_CODE'].map(k=>process.env[k]);
 if(codes.some(c=>!c||c.length<2)||codes[0]===codes[1])throw Error('Set distinct guest and guest host codes, at least 2 characters each');
 }
  for(const [name,key,role] of accounts) {
    const existing = db.prepare('SELECT id FROM users WHERE username=?').get(name);
    if(existing) continue;
    const password=process.env[key];
    if(!password || password.length<2 || Buffer.byteLength(password)>72) throw new Error('Set '+key+' to a unique password of 2 characters (maximum 72 bytes)');
    const hash=await bcrypt.hash(password,12);
    db.prepare('INSERT INTO users(username,password_hash,role) VALUES(?,?,?)').run(name,hash,role);
  }
};
