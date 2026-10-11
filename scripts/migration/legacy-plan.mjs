import {createHash} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function stableId(value){if(uuid.test(value))return value;const h=createHash('sha256').update('techademy-legacy:'+value).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;}
export function planLegacy(records,userMap){
 const mapped=id=>{const v=userMap[id];if(!uuid.test(v||''))throw Error('Missing/invalid user mapping for legacy identity '+id);return v};
 const plan={profiles:[],spaces:[],space_members:[],posts:[],comments:[],likes:[],bookmarks:[],courses:[],enrollments:[],progress:[],events:[],rsvps:[],connections:[],messages:[]};
 for(const record of records){const d=typeof record.data==='string'?JSON.parse(record.data):record.data||{},owner=mapped(record.owner),base={id:stableId(record.id),owner,created_at:new Date(record.created).toISOString()};
 switch(record.kind){
 case 'profile':plan.profiles.push({id:owner,name:d.name||'Member',bio:d.bio||'',location:d.location||'',role:d.role==='Admin'?'admin':d.role==='Moderator'?'moderator':'member',is_trainer:d.role==='Trainer',banned:!!d.banned,created_at:base.created_at});break;
 case 'space':plan.spaces.push({...base,title:d.title,visibility:d.visibility||'Public'});for(const m of d.members||[])plan.space_members.push({id:stableId(record.id+':'+m),owner,space_id:base.id,user_id:mapped(m)});break;
 case 'post':if(d.file_id)throw Error('Legacy attachments require a separately reviewed file migration.');plan.posts.push({...base,text:d.text,space_id:d.space?stableId(d.space):null,image:d.image||''});break;
 case 'comment':plan.comments.push({...base,post_id:stableId(d.post),text:d.text});break;
 case 'reaction':case 'bookmark':plan[record.kind==='reaction'?'likes':'bookmarks'].push({...base,post_id:stableId(d.post)});break;
 case 'course':plan.courses.push({...base,title:d.title,description:d.description||'',lessons:d.lessons||[]});break;
 case 'enrollment':case 'progress':plan[record.kind==='progress'?'progress':'enrollments'].push({...base,course_id:stableId(d.course),...(record.kind==='progress'?{lesson:d.lesson}:{})});break;
 case 'event':plan.events.push({...base,title:d.title,description:d.description||'',topic:d.topic||'',date:new Date(d.date).toISOString(),url:d.url||''});break;
 case 'rsvp':plan.rsvps.push({...base,event_id:stableId(d.event)});break;
 case 'connection':case 'message':plan[record.kind==='message'?'messages':'connections'].push({...base,to_user:mapped(d.to),...(record.kind==='message'?{text:d.text}:{})});break;
 default:throw Error('Unsupported legacy kind: '+record.kind+'. Review before importing.');
 }}return plan;
}
