import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
function load(path){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const exports={};vm.runInNewContext(code,{exports,require,TextDecoder,URL,Uint8Array});return exports}
const {schemas,toDB,fromDB,encodeCursor,decodeCursor}=load('lib/community-contract.ts');
const {uploadLimits,validSignature}=load('lib/uploads.ts');
let count=0;function check(name,fn){fn();console.log('PASS '+name);count++}
const id='00000000-0000-4000-8000-000000000001';
check('Post rejects script URLs',()=>assert.equal(schemas.post.safeParse({text:'Hello',image:'javascript:alert(1)'}).success,false));
check('Post rejects oversized text',()=>assert.equal(schemas.post.safeParse({text:'x'.repeat(10001)}).success,false));
check('Unknown payload properties discarded',()=>assert.equal(toDB('post',{text:'Hello',owner:id}).owner,undefined));
check('Valid post maps normalized fields',()=>assert.equal(toDB('post',{text:'Hello',space:id}).space_id,id));
check('Course rejects unsafe resource URL',()=>assert.equal(schemas.course.safeParse({title:'C',lessons:[{title:'L',url:'data:text/html,x'}]}).success,false));
check('Event rejects invalid date',()=>assert.equal(schemas.event.safeParse({title:'E',date:'bad'}).success,false));
check('Report needs a reason',()=>assert.equal(schemas.report.safeParse({post:id,reason:''}).success,false));
check('Cursor round trips equal timestamp and ID',()=>{const d=decodeCursor(encodeCursor({created_at:'2026-10-09T12:30:01.123456+00:00',id}));assert.equal(d.uuid,id);assert.equal(d.date,'2026-10-09T12:30:01.123456+00:00')});
check('Cursor rejects query injection',()=>assert.throws(()=>decodeCursor(encodeURIComponent(JSON.stringify(['now(),id.gt.0',id])))));
check('Role converts to existing UI name',()=>assert.equal(fromDB('profile',{id,role:'moderator'}).role,'Moderator'));
check('PNG signature accepted',()=>assert.equal(validSignature('image/png',new Uint8Array([137,80,78,71,13,10,26,10])),true));
check('Disguised HTML rejected as image or PDF',()=>{for(const mime of Object.keys(uploadLimits))assert.equal(validSignature(mime,new TextEncoder().encode('<html>bad</html>')),false)});
check('Unsupported upload types rejected',()=>assert.equal(validSignature('text/html',new TextEncoder().encode('%PDF-1.7')),false));
check('Image and PDF size ceilings',()=>{assert.equal(uploadLimits['image/png'],5*1024*1024);assert.equal(uploadLimits['application/pdf'],10*1024*1024)});
console.log(count+' validation checks passed');
