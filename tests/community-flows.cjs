const ts=require('typescript'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync('drizzle/0000_odd_marvel_boy.sql','utf8'));
function statement(sql){let args=[];return {bind(...v){args=v;return this},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return sqlite.prepare(sql).run(...args)}}}
const db={prepare:statement,async batch(statements){return Promise.all(statements.map(s=>s.run()))}};
const users={admin:{userId:'a',email:'ashok.reddy@techademy.com',displayName:'Admin'},learner:{userId:'l',email:'learner@example.com',displayName:'Learner'},other:{userId:'o',email:'other@example.com',displayName:'Other'},trainer:{userId:'t',email:'trainer@example.com',displayName:'Trainer'},moderator:{userId:'m',email:'moderator@example.com',displayName:'Moderator'}};
let identity=users.admin,passed=0,failures=[];
const source=fs.readFileSync('app/api/community/route.ts','utf8').replace(/^import .*;\n/gm,'');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{},getChatGPTUser:async()=>identity,env:{DB:db},Response,Request,URL,crypto:require('node:crypto').webcrypto,console:{error(){}}};vm.createContext(ctx);vm.runInContext(code,ctx);
async function get(){return ctx.exports.GET()}
async function state(){return (await get()).json()}
async function request(b){return ctx.exports.POST(new Request('https://test.local/api/community',{method:'POST',headers:{'Content-Type':'application/json',origin:'https://test.local'},body:JSON.stringify(b)}))}
async function save(kind,data,id){return request({action:'save',kind,data,id})}
async function create(kind,data){let r=await save(kind,data);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));return (await r.json()).id}
async function del(id){return request({action:'delete',id})}
async function test(name,f){try{await f();passed++;console.log('PASS '+name)}catch(e){failures.push(name);console.error('FAIL '+name+': '+e.message)}}
(async()=>{
for(const u of Object.values(users)){identity=u;await state()}
identity=users.admin;
const profiles=(await state()).records.filter(r=>r.kind==='profile');
for(const [key,role] of [['trainer','Trainer'],['moderator','Moderator']]){const p=profiles.find(p=>p.owner===users[key].userId);await save('profile',{...p,role},p.id)}
const privateSpace=await create('space',{title:'Private',visibility:'Private',members:['l']});
identity=users.learner;const privatePost=await create('post',{text:'Sensitive',space:privateSpace});
const comment=await create('comment',{post:privatePost,text:'Private comment'});
await test('Private-space membership grants read access',async()=>assert((await state()).records.some(r=>r.id===privatePost)));
identity=users.other;
await test('Nonmembers cannot read posts or comments',async()=>assert(!(await state()).records.some(r=>[privatePost,comment,privateSpace].includes(r.id))));
await test('Nonmembers cannot bookmark private posts',async()=>assert.equal((await save('bookmark',{post:privatePost})).status,403));
identity=users.moderator;
await test('Moderator cannot move an inaccessible private post to public',async()=>assert.equal((await save('post',{text:'Leaked',space:''},privatePost)).status,403));
await test('Moderator cannot delete inaccessible private content',async()=>assert.equal((await del(comment)).status,403));
identity=users.admin;await save('space',{title:'Private',visibility:'Private',members:[]},privateSpace);
identity=users.learner;
await test('Revoked member cannot move old private post to public',async()=>assert.equal((await save('post',{text:'Leaked',space:''},privatePost)).status,403));
identity=users.trainer;
const course=await create('course',{title:'Course',description:'Intro',lessons:[{title:'First',url:'https://example.com/lesson',text:'Notes'}]});
const event=await create('event',{title:'Webinar',date:'2026-10-20T12:00:00Z',url:'https://example.com/event'});
identity=users.learner;
await test('Learner cannot create courses or events',async()=>{assert.equal((await save('course',{title:'Bad',lessons:[]})).status,403);assert.equal((await save('event',{title:'Bad',date:'2026-10-20'})).status,403)});
await test('Lesson progress requires enrollment',async()=>assert.equal((await save('progress',{course,lesson:0})).status,403));
await create('enrollment',{course});
await test('Enrolled learner can complete a lesson once',async()=>{await create('progress',{course,lesson:0});await create('progress',{course,lesson:0});assert.equal((await state()).records.filter(r=>r.kind==='progress'&&r.course===course).length,1)});
await test('Invalid lesson index rejected',async()=>assert.equal((await save('progress',{course,lesson:100})).status,400));
await test('Repeated RSVP creates one record and cancellation removes it',async()=>{const id=await create('rsvp',{event});await create('rsvp',{event});assert.equal((await state()).records.filter(r=>r.kind==='rsvp'&&r.event===event).length,1);assert.equal((await del(id)).status,200)});
const message=await create('message',{to:'o',text:'Private hello'});
identity=users.other;
await test('Recipient reads message but cannot edit it',async()=>{assert((await state()).records.some(r=>r.id===message));assert.equal((await save('message',{to:'l',text:'Overwrite'},message)).status,403)});
identity=users.trainer;
await test('Third member cannot read messages',async()=>assert(!(await state()).records.some(r=>r.id===message)));
await test('Malformed course payload returns a validation error',async()=>assert.equal((await save('course',{title:'Bad',lessons:[null]})).status,400));
await test('Invalid event link rejected',async()=>assert.equal((await save('event',{title:'Bad link',date:'2026-10-20T12:00:00Z',url:'javascript:alert(1)'})).status,400));
await test('Invalid event description type rejected',async()=>assert.equal((await save('event',{title:'Bad description',description:{bad:true},date:'2026-10-20T12:00:00Z'})).status,400));
identity=users.learner;const publicPost=await create('post',{text:'Public'});const reply=await create('comment',{post:publicPost,text:'Reply'});await create('bookmark',{post:publicPost});
await test('Deleting a post cleans related comments and bookmarks',async()=>{await del(publicPost);assert.equal(sqlite.prepare("SELECT count(*) as n FROM community_records WHERE json_extract(data,'$.post')=?").get(publicPost).n,0)});
await test('Identity responses are not cacheable',async()=>assert.match((await get()).headers.get('Cache-Control')||'',/no-store/));
await test('Null request body returns validation error',async()=>assert.equal((await request(null)).status,400));
identity=users.other;
await test('Enrollment and progress are private to the learner',async()=>assert(!(await state()).records.some(r=>['progress','enrollment'].includes(r.kind)&&r.owner==='l')));
await test('Other profile emails are hidden from learners',async()=>assert((await state()).records.filter(r=>r.kind==='profile'&&r.owner!=='o').every(r=>r.email===undefined)));
await test('Stale edit does not recreate deleted content',async()=>assert.equal((await save('post',{text:'Restore'},publicPost)).status,404));
await test('Malformed JSON returns validation error',async()=>assert.equal((await ctx.exports.POST(new Request('https://test.local/api/community',{method:'POST',headers:{origin:'https://test.local'},body:'{'}))).status,400));
identity=users.admin;
await test('Deleting course removes enrollment and progress',async()=>{await del(course);assert.equal(sqlite.prepare("SELECT count(*) as n FROM community_records WHERE json_extract(data,'$.course')=?").get(course).n,0)});
console.log('\n'+passed+' passed; '+failures.length+' failed');
if(failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
