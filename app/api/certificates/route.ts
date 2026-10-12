import {z} from 'zod';
import {authenticated} from '../../../lib/supabase/server';
import {settings} from '../../../lib/supabase/config';
import {cleanTemplate,defaultTemplate} from '../../../lib/certificates/template';
import {parseAttendance} from '../../../lib/certificates/csv';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
function fail(e:any){
 if(e.message==='UNAUTHENTICATED')return json({error:'Please sign in.'},401);
 if(e.message==='FORBIDDEN')return json({error:'Admin access required or account unavailable.'},403);
 if(['42P01','PGRST205','PGRST202'].includes(e.code))return json({error:'Certificate setup is pending. Apply the certificate database migration first.'},503);
 return json({error:e instanceof z.ZodError?'Check the supplied fields.':e.message||'Certificate request failed.'},400);
}
export async function GET(req:Request){try{
 const {db,profile}=await authenticated(),url=new URL(req.url),action=url.searchParams.get('action');
 if(action==='document'){
  const id=z.string().uuid().parse(url.searchParams.get('id'));
  const {data:c,error}=await db.from('certificates').select('*').eq('id',id).single();if(error||!c)return json({error:'Certificate not found.'},404);
  const {data:t,error:te}=await db.from('certificate_templates').select('html').eq('id',c.template_id).single();if(te)throw te;
  return json({certificate:c,html:cleanTemplate(t.html)});
 }
 if(action==='admin'){
  if(profile.role!=='admin')throw Error('FORBIDDEN');
  const results=await Promise.all([db.from('certificate_templates').select('id,name,created_at').order('created_at',{ascending:false}).limit(200),db.from('events').select('id,title,date').order('date',{ascending:false}).limit(500),db.from('attendance_batches').select('id,webinar_title,created_at').order('created_at',{ascending:false}).limit(50)]);
  for(const r of results)if(r.error)throw r.error;
  return json({templates:results[0].data,events:results[1].data,batches:results[2].data,defaultHtml:cleanTemplate(defaultTemplate)});
 }
 if(action==='batch'){
  if(profile.role!=='admin')throw Error('FORBIDDEN');
  const id=z.string().uuid().parse(url.searchParams.get('id'));const rows:any[]=[];
  for(let offset=0;offset<5000;offset+=500){const {data,error}=await db.from('attendance_rows').select('*').eq('batch_id',id).order('id').range(offset,offset+499);if(error)throw error;rows.push(...data);if(data.length<500)break}
  return json({rows});
 }
 const offset=z.coerce.number().int().min(0).max(100000).parse(url.searchParams.get('offset')||'0');
 // Explicit learner filter even for administrators: this is My Certificates.
 const {data,error}=await db.from('certificates').select('id,learner_name,webinar_title,webinar_date,issued_at').eq('learner_id',profile.id).order('issued_at',{ascending:false}).order('id').range(offset,offset+24);if(error)throw error;
 return json({certificates:data,hasMore:data.length===25});
}catch(e){return fail(e)}}
export async function POST(req:Request){try{
 if(req.headers.get('origin')!==settings().site)return json({error:'Forbidden'},403);
 if(Number(req.headers.get('content-length')||0)>3_000_000)return json({error:'Upload is too large.'},413);
 const {db,user,profile}=await authenticated();if(profile.role!=='admin')throw Error('FORBIDDEN');
 const raw=await req.text();if(new TextEncoder().encode(raw).length>3_000_000)return json({error:'Upload is too large.'},413);
 const input=JSON.parse(raw);
 if(input.action==='template'||input.action==='preview'){
  const b=z.object({name:z.string().trim().min(1).max(100),html:z.string().min(1).max(2_000_000)}).parse(input),html=cleanTemplate(b.html);
  if(input.action==='preview')return json({html});
  const {data,error}=await db.from('certificate_templates').insert({name:b.name,html,created_by:user.id}).select('id,name').single();if(error)throw error;return json({template:data,html});
 }
 if(input.action==='import'){
  const b=z.object({event:z.string().uuid(),template:z.string().uuid(),filename:z.string().max(200),csv:z.string().max(2_000_000)}).parse(input);
  const attendance=parseAttendance(b.csv);
  const {data,error}=await db.rpc('import_certificate_attendance',{p_event:b.event,p_template:b.template,p_filename:b.filename,p_rows:attendance.rows});if(error)throw error;
  return json({batch:data,sourceRows:attendance.sourceRows,duplicates:attendance.duplicates});
 }
 if(input.action==='issue'){
  const b=z.object({batch:z.string().uuid(),rows:z.array(z.string().uuid()).min(1).max(5000)}).parse(input);
  const {data,error}=await db.rpc('issue_attendance_certificates',{p_batch:b.batch,p_rows:b.rows});if(error)throw error;return json({issued:data});
 }
 return json({error:'Unknown action.'},400);
}catch(e){return fail(e)}}
