const ts=require('typescript'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync('drizzle/0000_odd_marvel_boy.sql','utf8'));
const db={async batch(statements){return Promise.all(statements.map(s=>s.run()))},prepare(sql){let args=[];return {bind(...v){args=v;return this},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){return sqlite.prepare(sql).run(...args)}}}};
let identity={userId:'owner',email:'ashok.reddy@techademy.com',displayName:'Ashok'};
const code=ts.transpileModule(fs.readFileSync('app/api/community/route.ts','utf8').replace(/^import .*;\n/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{},getChatGPTUser:async()=>identity,env:{DB:db},Response,Request,URL,crypto:require('node:crypto').webcrypto,console};vm.createContext(ctx);vm.runInContext(code,ctx);
async function read(){return (await ctx.exports.GET()).json()}
async function send(b,origin='https://test.local'){return ctx.exports.POST(new Request('https://test.local/api/community',{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify(b)}))}
(async()=>{
 await read();let r=await send({action:'save',kind:'space',data:{title:'Private team',visibility:'Private',members:[]}});assert.equal(r.status,200);let space=(await r.json()).id;
 r=await send({action:'save',kind:'post',data:{text:'Private message',space}});let post=(await r.json()).id;
 identity={userId:'learner',email:'learner@example.com',displayName:'Learner'};let state=await read();assert.equal(state.me.role,'Learner');assert(!state.records.some(r=>r.id===space||r.id===post));
 assert.equal((await send({action:'save',kind:'comment',data:{post,text:'Intrusion'}})).status,403);
 assert.equal((await send({action:'save',kind:'space',data:{title:'Bad'}})).status,403);
 assert.equal((await send({action:'save',id:post,data:{text:'Edit attack'}})).status,403);
 assert.equal((await send({action:'save',id:state.me.id,data:{name:'Learner',role:'Admin'}})).status,200);
 assert.equal((await read()).me.role,'Learner');
 assert.equal((await send({action:'save',kind:'post',data:{text:'CSRF'}},'https://evil.local')).status,403);
 r=await send({action:'save',kind:'post',data:{text:'Hello'}});const publicPost=(await r.json()).id;
 await Promise.all([send({action:'save',kind:'reaction',data:{post:publicPost}}),send({action:'save',kind:'reaction',data:{post:publicPost}})]);
 assert.equal((await read()).records.filter(r=>r.kind==='reaction').length,1);
 identity=null;assert.equal((await ctx.exports.GET()).status,401);
 console.log('PASS: identity, private space isolation, forbidden edits, role escalation, origin validation, concurrent reaction deduplication.');
})().catch(e=>{console.error(e);process.exit(1)});
