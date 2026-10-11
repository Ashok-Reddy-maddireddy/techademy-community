import {readFile,writeFile} from 'node:fs/promises';
import {planLegacy} from './legacy-plan.mjs';
import {spawnSync} from 'node:child_process';
process.umask(0o077);
const [input,mapping,...flags]=process.argv.slice(2);
if(!input||!mapping)throw Error('Usage: npm run import:legacy -- export.json user-map.json [--apply-to-empty-community]');
const source=JSON.parse(await readFile(input,'utf8')),map=JSON.parse(await readFile(mapping,'utf8'));
const plan=planLegacy(Array.isArray(source)?source:source.records,map);
// SQL quotes JSON; never interpolate external text as identifiers or executable SQL.
const literal=v=>"'"+JSON.stringify(v).replaceAll("'","''")+"'::jsonb";
const tables=Object.keys(plan).filter(t=>t!=='profiles');
const checks=tables.map(t=>`if exists(select 1 from public.${t}) then raise exception 'Target community must be empty: ${t}'; end if;`).join('\n');
const profileCols=['name','bio','location','role','is_trainer','banned','created_at'];
const updates=plan.profiles.map(row=>`update public.profiles p set ${profileCols.map(c=>`${c}=x.${c}`).join(',')} from jsonb_populate_record(null::public.profiles,${literal(row)}) x where p.id=x.id;`).join('\n');
const inserts=tables.filter(t=>plan[t].length).map(t=>{const cols=Object.keys(plan[t][0]).join(',');return `insert into public.${t}(${cols}) select ${cols} from jsonb_populate_recordset(null::public.${t},${literal(plan[t])});`;}).join('\n');
const ids=[...new Set(Object.values(map))];
const verify=`if (select count(*) from public.profiles where id in(select jsonb_array_elements_text(${literal(ids)})::uuid))<>${ids.length} then raise exception 'Create all mapped Supabase accounts first'; end if;`;
const sql=`begin;\nlock table ${['profiles',...tables].map(t=>'public.'+t).join(',')} in exclusive mode;\ndo $$begin ${checks}\n${verify}\nend $$;\n${updates}\n${inserts}\ncommit;\n`;
const output=input+'.import.sql';await writeFile(output,sql,{mode:0o600});
console.log('Import plan:',Object.fromEntries(Object.entries(plan).map(([k,v])=>[k,v.length])));console.log('SQL written to '+output+'. Review profile roles and identity mappings.');
if(!flags.includes('--apply-to-empty-community')){console.log('Dry run: no database changes.');process.exit(0)}
if(!process.env.SUPABASE_DB_URL)throw Error('Set SUPABASE_DB_URL securely.');
const result=spawnSync('psql',['-X','--set','ON_ERROR_STOP=1','--file',output],{env:{...process.env,PGDATABASE:process.env.SUPABASE_DB_URL,PGSSLMODE:'require'},stdio:['ignore','pipe','pipe']});
if(result.error||result.status!==0)throw Error('Import failed and rolled back. Check the reviewed SQL locally; credentials were not logged.');
console.log('Import transaction committed. Legacy source unchanged.');
