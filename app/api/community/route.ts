import {authenticated} from '../../../lib/supabase/server';
import {settings} from '../../../lib/supabase/config';
import {tableFor,schemas,fromDB,toDB,encodeCursor,decodeCursor,type Kind} from '../../../lib/community-contract';
import {z} from 'zod';
export const dynamic='force-dynamic';
const json=(v:any,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
function failure(e:any){
 if(e.message==='UNAUTHENTICATED')return json({error:'Please sign in.'},401);
 if(e.message==='FORBIDDEN')return json({error:'Your account does not have access.'},403);
 if(e instanceof z.ZodError||e instanceof SyntaxError)return json({error:'Check the form fields and try again.'},400);
 if(e.code==='42501')return json({error:'You do not have permission.'},403);
 if(e.code==='P0001')return json({error:'Too many requests. Please wait a minute.'},429);
 if(['23503','23514','22P02','PGRST116'].includes(e.code))return json({error:'The record is unavailable or the supplied values are invalid.'},400);
 console.error('Community operation failed',e.code||e.message);
 return json({error:'Unable to complete the request.'},500);
}
export async function GET(req:Request){
 try{
 const {db,user,profile}=await authenticated(),url=new URL(req.url);
 const kind=url.searchParams.get('kind') as Kind|null;
 if(kind&&!Object.hasOwn(tableFor,kind))return json({error:'Unknown collection.'},400);
 const kinds:Kind[]=kind?[kind]:['profile','space','post','course','event','rsvp','bookmark','enrollment','progress','connection','message','notification',...(profile.role==='admin'||profile.role==='moderator'?['report' as Kind]:[])];
 let records:any[]=[],next:Record<string,string|null>={};
 await Promise.all(kinds.map(async k=>{
  let q=db.from(tableFor[k]).select(k==='space'?'*,space_members(user_id)':k==='post'?'*,comments(count),likes(count)':'*').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(26);
  if(k==='post'&&url.searchParams.get('space'))q=q.eq('space_id',z.string().uuid().parse(url.searchParams.get('space')));
  const search=url.searchParams.get('q')?.trim().slice(0,100);
  if(search){const col=k==='post'?'text':k==='profile'?'name':['course','event','space'].includes(k)?'title':null;if(col)q=q.ilike(col,'%'+search.replace(/[%_\\]/g,'\\$&')+'%')}
  if(kind&&url.searchParams.get('cursor')){const c=decodeCursor(url.searchParams.get('cursor')!);q=q.or('created_at.lt.'+c.date+',and(created_at.eq.'+c.date+',id.lt.'+c.uuid+')')}
  const {data,error}=await q;if(error)throw error;
  const batch=(data||[]).slice(0,25);next[k]=(data||[]).length>25?encodeCursor(batch[24]):null;records.push(...batch.map(r=>fromDB(k,r)));
 }));
 const loadedPostIds=new Set(records.filter(r=>r.kind==='post').map(r=>r.id));
 const savedIds=[...new Set(records.filter(r=>r.kind==='bookmark').map(r=>r.post))].filter(id=>!loadedPostIds.has(id));
 if(savedIds.length){const {data,error}=await db.from('posts').select('*,comments(count),likes(count)').in('id',savedIds);if(error)throw error;const existing=new Set(records.filter(r=>r.kind==='post').map(r=>r.id));records.push(...(data||[]).filter(r=>!existing.has(r.id)).map(r=>fromDB('post',r)))}
 const posts=records.filter(r=>r.kind==='post').map(r=>r.id);
 if(posts.length){
  await Promise.all([
   (async()=>{const {data,error}=await db.from('likes').select('*').eq('owner',user.id).in('post_id',posts);if(error)throw error;records.push(...(data||[]).map(r=>fromDB('reaction',r)))})(),
   ...(['comment','reaction','bookmark'] as Kind[]).map(async k=>{
    const {data,error}=await db.from(tableFor[k]).select('*').in('post_id',posts).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(251);
    if(error)throw error;records.push(...(data||[]).slice(0,250).map(r=>fromDB(k,r)));if((data||[]).length>250)next[k]=encodeCursor(data![249]);
   })
  ]);

 }
 // Fetch authors missing from the paged directory without exposing emails.
 const authorIds=[...new Set(records.flatMap(r=>[r.owner,r.to]).filter(Boolean))].filter(id=>!records.some(r=>r.kind==='profile'&&r.id===id));
 for(let offset=0;offset<authorIds.length;offset+=100){const {data,error}=await db.from('profiles').select('*').in('id',authorIds.slice(offset,offset+100));if(error)throw error;records.push(...(data||[]).map(r=>fromDB('profile',r)))}
 const me={...fromDB('profile',profile),email:user.email};
 if(!records.some(r=>r.kind==='profile'&&r.id===me.id))records.push(me);
 records=[...new Map(records.map(r=>[r.kind+':'+r.id,r])).values()];
 return json({me,records,next});
 }catch(e){return failure(e)}
}
export async function POST(req:Request){
 try{
 if(req.headers.get('origin')!==settings().site)return json({error:'Invalid request origin.'},403);
 if(Number(req.headers.get('content-length')||0)>150000)return json({error:'Request too large.'},413);
 const raw=await req.text();if(raw.length>150000)return json({error:'Request too large.'},413);
 const b=z.object({action:z.enum(['save','delete']),kind:z.enum(Object.keys(tableFor) as [Kind,...Kind[]]),id:z.string().uuid().optional(),data:z.record(z.any()).default({})}).parse(JSON.parse(raw));
 const {db,user,profile}=await authenticated(),table=tableFor[b.kind];
 if(b.action==='delete'){if(!b.id)return json({error:'Choose a record.'},400);const {data,error}=await db.from(table).delete().eq('id',b.id).select('id');if(error)throw error;if(!data?.length)return json({error:'Record unavailable or access denied.'},403);return json({ok:true})}
 const v=schemas[b.kind].parse(b.data),row=toDB(b.kind,v);
 if(b.kind==='profile'){
  if(profile.role!=='admin'){delete row.role;delete row.banned;delete row.is_trainer}
  if(!b.id)return json({error:'Choose a profile.'},400);
 }
 if(b.kind==='space'){
  const {data,error}=await db.rpc('save_space',{space_id:b.id||null,space_title:v.title,space_visibility:v.visibility,member_ids:v.members});if(error)throw error;return json({ok:true,id:data})
 }
 if(b.kind==='report'&&profile.role!=='admin'&&profile.role!=='moderator')delete row.resolved;
 if(b.id){
  const {data,error}=await db.from(table).update(row).eq('id',b.id).select('id').single();if(error)throw error;return json({ok:true,id:data.id});
 }
 if(['profile','notification'].includes(b.kind))return json({error:'Unsupported operation.'},403);
 const unique:Record<string,string>={reaction:'owner,post_id',bookmark:'owner,post_id',enrollment:'owner,course_id',progress:'owner,course_id,lesson',rsvp:'owner,event_id',connection:'owner,to_user',report:'owner,post_id'};
 const insert={...row,owner:user.id};
 const q=unique[b.kind]?db.from(table).upsert(insert,{onConflict:unique[b.kind],ignoreDuplicates:true}):db.from(table).insert(insert);
 const {data,error}=await q.select('id');if(error)throw error;
 // An idempotent insert can return no rows when another tab already saved it.
 if(!data?.[0]?.id&&(b.kind==='reaction'||b.kind==='bookmark')){
 const existing=await db.from(table).select('id').eq('owner',user.id).eq('post_id',row.post_id).single();
 if(existing.error)throw existing.error;return json({ok:true,id:existing.data.id});
 }
 return json({ok:true,id:data?.[0]?.id});
 }catch(e){return failure(e)}
}
