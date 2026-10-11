import {authenticated} from './supabase/server';
import {tableFor,fromDB,encodeCursor,decodeCursor,type Kind} from './community-contract';
import {z} from 'zod';

// Request-scoped, authenticated reads shared by server rendering and API refreshes.
// Never cache this data across requests or use the service-role client here.
export async function loadCommunity(url:URL){
 const started=performance.now();
 const {db,user,profile}=await authenticated();
 const authMs=performance.now()-started;
 const feedOnly=url.searchParams.get("scope")==="feed";
 const kind=url.searchParams.get('kind') as Kind|null;
 if(kind&&!Object.hasOwn(tableFor,kind))throw new Error('UNKNOWN_COLLECTION');
 const kinds:Kind[]=kind?[kind]:feedOnly?['profile','space','post']:['profile','space','post','course','event','rsvp','bookmark','enrollment','progress','connection','message','notification',...(profile.role==='admin'||profile.role==='moderator'?['report' as Kind]:[])];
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
 const primaryMs=performance.now()-started-authMs;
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
 console.info("community-load",{scope:kind|| (feedOnly?"feed":"full"),authMs:Math.round(authMs),primaryMs:Math.round(primaryMs),relatedMs:Math.round(performance.now()-started-authMs-primaryMs),totalMs:Math.round(performance.now()-started)});
 return {me,records,next,...(feedOnly?{partial:true}:{})};
}
