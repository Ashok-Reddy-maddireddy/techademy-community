import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
process.umask(0o077);
const dir=process.argv[2];if(!dir)throw Error('Usage: node scripts/migration/restore-plan.mjs backups/TIMESTAMP');
const manifest=JSON.parse(await readFile(path.join(dir,'manifest.json'),'utf8'));
for(const name of ['community.dump','auth-identities.dump']){const hash=createHash('sha256');for await(const b of fs.createReadStream(path.join(dir,name)))hash.update(b);if(hash.digest('hex')!==manifest.sha256[name])throw Error('Backup integrity check failed: '+name)}
const dest=path.resolve(dir,'restore-into-empty.sql');
const tables=['profiles','space_groups','spaces','space_members','files','posts','comments','likes','bookmarks','courses','enrollments','progress','events','rsvps','connections','messages','notifications','reports'];
await writeFile(dest,`-- REVIEW FIRST. Run matching migrations on a NEW empty Supabase project before this file.\n-- Never use this against an existing project. Requires privileges on auth.users.\nbegin;\nlock table auth.users,auth.identities,${tables.map(t=>'public.'+t).join(',')} in exclusive mode;\ndo $$begin\n${['auth.users','auth.identities',...tables.map(t=>'public.'+t)].map(t=>`if exists(select 1 from ${t}) then raise exception 'Restore target must be empty: ${t}'; end if;`).join('\n')}\nend $$;\nalter table auth.users disable trigger on_auth_user_created;\n`,{mode:0o600});
async function appendDump(file,args){await new Promise((resolve,reject)=>{const fd=fs.openSync(dest,'a',0o600);const child=spawn('pg_restore',['--data-only','--no-owner','--no-privileges',...args,path.join(dir,file)],{stdio:['ignore',fd,'pipe']});fs.closeSync(fd);child.stderr.resume();child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('pg_restore failed; do not execute the incomplete restore file.')))});}
await appendDump('auth-identities.dump',[]);
await appendDump('community.dump',['--schema=public']);
await writeFile(dest,'\nalter table auth.users enable trigger on_auth_user_created;\ncommit;\n',{flag:'a'});
console.log('Prepared '+dest+'. No database was contacted or changed. Review it, verify auth schema compatibility, then obtain approval before executing.');
console.log('Also restore uploads/ to a NEW R2 bucket with rclone copy; do not use sync/delete. Reconfigure SMTP, CAPTCHA, redirect URLs and Worker secrets.');
