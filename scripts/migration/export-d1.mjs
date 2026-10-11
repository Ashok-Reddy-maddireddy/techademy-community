import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
process.umask(0o077);
const {CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_API_TOKEN,D1_DATABASE_ID}=process.env;
if(!CLOUDFLARE_ACCOUNT_ID||!CLOUDFLARE_API_TOKEN||!D1_DATABASE_ID)throw Error('Set CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID and a read-only D1 token. For a managed Sites database, request a JSON export instead.');
let offset=0,records=[];
while(true){const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/d1/database/${D1_DATABASE_ID}/query`,{method:'POST',headers:{Authorization:'Bearer '+CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({sql:'SELECT id,kind,owner,data,created FROM community_records ORDER BY id LIMIT 500 OFFSET ?',params:[offset]})});const d=await r.json();if(!r.ok||!d.success)throw Error('D1 export failed; no source data was changed.');const batch=d.result[0].results;records.push(...batch);if(batch.length<500)break;offset+=500;}
await mkdir('migration-data',{recursive:true,mode:0o700});const dest=path.resolve('migration-data','legacy-'+Date.now()+'.json');await writeFile(dest,JSON.stringify({exported_at:new Date().toISOString(),records},null,2));console.log(`${records.length} records exported to ${dest}. Source unchanged.`);
