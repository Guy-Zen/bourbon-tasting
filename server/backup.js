const fs=require('fs'),path=require('path'),db=require('./db');
let running=false;
async function backup(){
 if(running||!process.env.DB_PATH)return;
 running=true;
 try{
 const dir=process.env.BACKUP_DIR||path.join(path.dirname(process.env.DB_PATH),'backups');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const dest=path.join(dir,'cask-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite');
 await db.backup(dest);fs.chmodSync(dest,0o600);
 const names=fs.readdirSync(dir).filter(n=>/^cask-.*\.sqlite$/.test(n)).sort();
 for(const n of names.slice(0,Math.max(0,names.length-30)))fs.unlinkSync(path.join(dir,n));
 }finally{running=false}
}
function start(){const run=()=>backup().catch(e=>console.error('Backup failed:',e.message));run();setInterval(run,86400000).unref()}
module.exports={backup,start};
