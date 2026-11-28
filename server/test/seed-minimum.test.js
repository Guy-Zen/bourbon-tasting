const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path');
process.env.DB_PATH=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'cask-seed-')),'test.sqlite');
process.env.NODE_ENV='production';
const seed=require('../seed'),db=require('../db'),bcrypt=require('bcrypt');
test('two-character credentials accepted for staging',async()=>{
 Object.assign(process.env,{ORGANIZER_PASSWORD:'a1',MEMBER_1_PASSWORD:'b2',MEMBER_2_PASSWORD:'c3',MEMBER_3_PASSWORD:'d4',MEMBER_4_PASSWORD:'e5',GUEST_CODE:'f6',GUEST_HOST_CODE:'g7'});
 await seed();
 assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,5);
 assert.equal(await bcrypt.compare('b2',db.prepare('SELECT password_hash FROM users WHERE username=?').get('Aftertaste Analyst').password_hash),true);
 process.env.GUEST_CODE='x';await assert.rejects(seed,/at least 2/);
});
