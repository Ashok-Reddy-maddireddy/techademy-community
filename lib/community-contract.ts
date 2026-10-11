import {z} from 'zod';
export const tableFor={profile:'profiles',space:'spaces',post:'posts',comment:'comments',reaction:'likes',bookmark:'bookmarks',course:'courses',enrollment:'enrollments',progress:'progress',event:'events',rsvp:'rsvps',connection:'connections',message:'messages',notification:'notifications',report:'reports'} as const;
export type Kind=keyof typeof tableFor;
const id=z.string().uuid(),text=(n:number)=>z.string().trim().min(1).max(n);
const https=z.string().url().refine(s=>/^https:\/\//i.test(s),'Use HTTPS');
const optionalLink=z.union([https,z.literal('')]).default('');
export const schemas:Record<Kind,z.ZodTypeAny>={
 profile:z.object({name:text(100),bio:z.string().max(2000).default(''),location:z.string().max(100).default(''),role:z.enum(['Admin','Moderator','Member','Trainer']).optional(),banned:z.boolean().optional()}),
 space:z.object({title:text(200),visibility:z.enum(['Public','Private']),members:z.array(id).max(2000).default([])}),
 post:z.object({text:text(10000),space:z.union([id,z.literal('')]).default(''),image:optionalLink,file_id:id.nullable().optional()}),
 comment:z.object({post:id,text:text(3000)}),reaction:z.object({post:id}),bookmark:z.object({post:id}),
 course:z.object({title:text(200),description:z.string().max(10000).default(''),lessons:z.array(z.object({title:text(200),url:optionalLink,text:z.string().max(10000).default('')})).max(200)}),
 enrollment:z.object({course:id}),progress:z.object({course:id,lesson:z.number().int().min(0)}),
 event:z.object({title:text(200),description:z.string().max(10000).default(''),topic:z.string().max(100).default(''),date:z.string().datetime({offset:true}),url:optionalLink}),
 rsvp:z.object({event:id}),connection:z.object({to:id}),message:z.object({to:id,text:text(5000)}),
 notification:z.object({read_at:z.string().datetime().nullable()}),report:z.object({post:id,reason:text(1000),resolved:z.boolean().optional()})
};
export function fromDB(kind:Kind,r:any){
 const p={...r,kind,owner:r.owner||r.id,created:new Date(r.created_at).getTime()};
 if(kind==='post'){p.comment_count=r.comments?.[0]?.count||0;p.like_count=r.likes?.[0]?.count||0;delete p.comments;delete p.likes}
 if(kind==='profile')p.role=r.role==='admin'?'Admin':r.role==='moderator'?'Moderator':r.is_trainer?'Trainer':'Member';
 if(kind==='space')p.members=(r.space_members||[]).map((m:any)=>m.user_id);
 if('space_id' in r)p.space=r.space_id||'';
 if('post_id' in r)p.post=r.post_id;
 if('course_id' in r)p.course=r.course_id;
 if('event_id' in r)p.event=r.event_id;
 if('to_user' in r)p.to=r.to_user;
 return p;
}
export function toDB(kind:Kind,data:any){
 const v=schemas[kind].parse(data),r:any={...v};
 for(const [a,b] of [['space','space_id'],['post','post_id'],['course','course_id'],['event','event_id'],['to','to_user']])if(a in r){r[b]=r[a]||null;delete r[a]}
 if(kind==='profile'&&v.role){r.role=v.role==='Admin'?'admin':v.role==='Moderator'?'moderator':'member';r.is_trainer=v.role==='Trainer'}
 return r;
}
export function encodeCursor(r:any){return encodeURIComponent(JSON.stringify([r.created_at,r.id]))}
export function decodeCursor(s:string){const [date,uuid]=z.tuple([z.string().datetime({offset:true}),id]).parse(JSON.parse(decodeURIComponent(s)));return {date,uuid}}
