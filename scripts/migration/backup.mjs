import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,copyFile,readdir,chmod} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import path from 'node:path';
process.umask(0o077);
if(!process.env.SUPABASE_DB_URL)throw Error('Set SUPABASE_DB_URL securely in your shell.');
const dir=path.resolve('backups',new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(dir,{recursive:true,mode:0o700});
function run(args){const r=spawnSync('pg_dump',args,{env:{...process.env,PGDATABASE:process.env.SUPABASE_DB_URL,PGSSLMODE:'require'},stdio:['ignore','pipe','pipe']});if(r.error||r.status!==0)throw Error('pg_dump failed. Check the PostgreSQL client version, connection and permissions; credentials were not logged.');}
run(['--format=custom','--no-owner','--no-privileges','--schema=public','--schema=private','--file='+path.join(dir,'community.dump')]);
// Auth sessions and tokens expire: preserve users and linked identities, not sessions.
run(['--format=custom','--data-only','--no-owner','--no-privileges','--table=auth.users','--table=auth.identities','--file='+path.join(dir,'auth-identities.dump')]);
await mkdir(path.join(dir,'migrations'));for(const f of await readdir('supabase/migrations'))await copyFile('supabase/migrations/'+f,path.join(dir,'migrations',f));
let r2=false;
if(process.env.BACKUP_R2_REMOTE){const r=spawnSync('rclone',['copy',process.env.BACKUP_R2_REMOTE,path.join(dir,'uploads'),'--quiet'],{stdio:['ignore','pipe','pipe']});if(r.error||r.status!==0)throw Error('R2 backup failed. Database dumps remain available; do not mark this backup complete.');r2=true;}
const hashes={};for(const name of ['community.dump','auth-identities.dump']){const hash=createHash('sha256');for await(const chunk of createReadStream(path.join(dir,name)))hash.update(chunk);hashes[name]=hash.digest('hex');await chmod(path.join(dir,name),0o600)}
await writeFile(path.join(dir,'manifest.json'),JSON.stringify({created_at:new Date().toISOString(),sha256:hashes,r2_included:r2,notes:'Database and R2 snapshots are sequential. Pause writes for a consistent final cutover backup. Auth provider/SMTP/CAPTCHA settings are configured separately.'},null,2));
console.log('Backup saved: '+dir);console.log(r2?'R2 files included.':'R2 files NOT included. Configure BACKUP_R2_REMOTE before relying on this as a full backup.');
console.log('Copy this sensitive backup to an encrypted independent location and test restoration.');
