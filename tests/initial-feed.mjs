import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {renderToString} from 'react-dom/server';
const require=createRequire(import.meta.url);
function compile(file,mocks,globals={}){
 const source=readFileSync(new URL(file,import.meta.url),'utf8');
 const exports={};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>name in mocks?mocks[name]:require(name),console,Error,...globals});
 return exports;
}
const data={me:{kind:'profile',id:'me',owner:'me',name:'Learner',role:'Member'},records:[{kind:'profile',id:'me',owner:'me',name:'Learner',role:'Member'},{kind:'space',id:'space1',title:'Study',visibility:'Public'},{kind:'post',id:'p',owner:'me',text:'Initial feed is ready',created:Date.now(),like_count:2,comment_count:0}],next:{post:'cursor'}};
const config={url:'https://example.supabase.co',key:'public'};
const channel={on(){return this},subscribe(){}};
const mocks={'../lib/supabase/browser':{browserClient:()=>({channel:()=>channel,removeChannel:()=>{}})},'../lib/post-toggle':{setPostToggle:()=>{}}};
const {default:Community}=compile('../app/community.tsx',mocks);
const html=renderToString(React.createElement(Community,{config,initialData:data}));
assert(html.includes('Initial feed is ready'),'feed included in server HTML');
assert(!html.includes('Opening your community'),'no second client loading screen');
assert(html.replaceAll('<!-- -->','').includes('Load more posts'),'initial pagination retained');
let loads=0;
const pageMocks={'./community':{default:Community},'../lib/community-load':{loadCommunity:async()=>{loads++;return data}},'../lib/supabase/config':{settings:()=>({...config,site:'https://community.example'})},'next/navigation':{redirect:()=>{throw Error('REDIRECT')}}};
const {default:Page}=compile('../app/page.tsx',pageMocks,{URL});
await Page();assert.equal(loads,1,'page requests one authenticated data load');
pageMocks['../lib/community-load'].loadCommunity=async()=>{throw Error('UNAUTHENTICATED')};
await assert.rejects(Page,/REDIRECT/);
pageMocks['../lib/community-load'].loadCommunity=async()=>{throw Error('FORBIDDEN')};
await assert.rejects(Page,/FORBIDDEN/,'banned account receives no feed');
// Execute component effects with retained hook values to exercise initial hydration and space switches.
let values=[],index=0,effects=[],requests=0;
const hooks={useState(initial){const i=index++;if(!(i in values))values[i]=initial;return [values[i],v=>{values[i]=typeof v==='function'?v(values[i]):v}]},useRef(initial){const i=index++;return values[i]??(values[i]={current:initial})},useEffect(fn){effects.push(fn)}};
const {default:HookCommunity}=compile('../app/community.tsx',{...mocks,react:hooks},{setTimeout,clearTimeout,fetch:async()=>{requests++;return {ok:true,status:200,json:async()=>data}}});
function render(){index=0;effects=[];const tree=HookCommunity({config,initialData:data});for(const effect of effects)effect();return tree}
function find(node,predicate){if(!node||typeof node!=='object')return null;if(predicate(node))return node;for(const child of React.Children.toArray(node.props?.children)){const found=find(child,predicate);if(found)return found}return null}
let tree=render();render();assert.equal(requests,0,'initial effects do not refetch supplied feed');
find(tree,n=>n.type==='button'&&React.Children.toArray(n.props.children).includes('Study')).props.onClick();
tree=render();assert.equal(requests,1,'space switch fetches updated feed');
await new Promise(resolve=>setImmediate(resolve));
find(tree,n=>n.type==='button'&&React.Children.toArray(n.props.children).includes('Community feed')).props.onClick();
render();assert.equal(requests,2,'return to general feed refetches');
console.log('PASS: server-rendered feed, pagination, single load, auth failures, no mount refetch, and space switching.');
// Partial initial data hydrates in the background exactly once, with honest section states.
await new Promise(resolve=>setImmediate(resolve));
values=[];requests=0;
let finish;
const partial={...data,partial:true};
const {default:PartialCommunity}=compile('../app/community.tsx',{...mocks,react:hooks},{setTimeout,clearTimeout,fetch:()=>{requests++;return new Promise(resolve=>{finish=resolve})}});
function renderPartial(){index=0;effects=[];const tree=PartialCommunity({config,initialData:partial});for(const effect of effects)effect();return tree}
tree=renderPartial();renderPartial();assert.equal(requests,1,'background hydration starts once');
find(tree,n=>n.type==='button'&&React.Children.toArray(n.props.children).includes('Content library')).props.onClick();
tree=renderPartial();
assert(find(tree,n=>n.props?.role==='status'),'secondary section shows loading rather than empty results');
finish({ok:false,status:500,json:async()=>({error:'Temporary failure'})});
await new Promise(resolve=>setImmediate(resolve));
tree=renderPartial();
find(tree,n=>n.type==='button'&&n.props.children==='Retry').props.onClick();
assert.equal(requests,2,'failed hydration can retry');
finish({ok:true,status:200,json:async()=>({...data,records:[...data.records,{kind:'course',id:'c',title:'Loaded course'}]})});
await new Promise(resolve=>setImmediate(resolve));
tree=renderPartial();assert(!find(tree,n=>n.props?.role==='status'),'section opens when background data arrives');
assert(find(tree,n=>n.type==='h2'&&n.props.children==='Loaded course'),'secondary data remains accessible');
console.log('PASS: one background hydration, section loading, failure retry, and secondary content.');
