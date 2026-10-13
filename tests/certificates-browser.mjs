// Local browser integration test; API fixtures never touch real learners or issue certificates.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=await mkdtemp(path.join(tmpdir(),'certificates-test-'));
await build({stdin:{contents:"import React from 'react';import{createRoot}from'react-dom/client';import Certificates from './app/certificates/client';createRoot(document.getElementById('root')).render(<Certificates admin={true}/>);",resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',outfile:path.join(dir,'app.js'),jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent'});
// Use CJS for the sanitizer's dependency requires.
await build({entryPoints:['lib/certificates/template.ts'],bundle:true,platform:'node',format:'cjs',outfile:path.join(dir,'template.cjs'),logLevel:'silent'});
const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);const {cleanTemplate,defaultTemplate}=require(path.join(dir,'template.cjs'));
const html=cleanTemplate(defaultTemplate),script=await readFile(path.join(dir,'app.js')),css=await readFile('app/globals.css');
const server=createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');res.end(script)}else if(req.url==='/style.css'){res.setHeader('Content-Type','text/css');res.end(css)}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>')}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CERTIFICATE_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const id='12345678-1234-4234-8234-123456789012',cert={id,learner_name:'Alex Kumar',webinar_title:'Building Your First AI Agent',webinar_date:'2026-10-12T04:30:00Z',issued_at:'2026-10-12T06:30:00Z'};
 let issued=false,saved=false;
 await page.route('**/api/certificates*',async route=>{const req=route.request(),url=new URL(req.url());let data={certificates:[cert],hasMore:false};
  if(req.method()==='POST'){
   const b=req.postDataJSON();if(b.action==='preview')data={html:cleanTemplate(b.html)};
   if(b.action==='template'){saved=true;data={template:{id,name:b.name},html};}
   if(b.action==='import')data={batch:id,sourceRows:4,duplicates:1};
   if(b.action==='issue'){issued=true;data={issued:1};}
  }else if(url.searchParams.get('action')==='admin')data={templates:saved?[{id,name:'Default',created_at:cert.issued_at}]:[],events:[{id,title:cert.webinar_title,date:'2020-01-01T00:00:00Z'}],batches:[{id,webinar_title:cert.webinar_title,created_at:cert.issued_at}],defaultHtml:html};
  else if(url.searchParams.get('action')==='document')data={certificate:cert,html};
  else if(url.searchParams.get('action')==='batch')data={rows:[{id,display_name:'Alex',email:'alex@example.com',learner_name:'Alex Kumar',minutes:55,joins:2,status:issued?'already_issued':'matched'},{id:'missing',display_name:'Phone',email:'',minutes:1,joins:1,status:'missing_email'}]};
  await route.fulfill({json:data});
 });
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'View & download',exact:true}).click();
 await page.frameLocator('iframe').getByText('Alex Kumar',{exact:true}).waitFor();
 await page.locator('iframe').screenshot({path:path.join(dir,'default-certificate.png')});
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF',exact:true}).click();
 const file=await download;await file.saveAs(path.join(dir,'certificate.pdf'));assert((await readFile(path.join(dir,'certificate.pdf'))).subarray(0,5).toString()==='%PDF-');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:path.join(dir,'certificate-community-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Toggle navigation'}).click();
 assert(await page.locator('aside').isVisible());
 await page.getByRole('button',{name:'Toggle navigation'}).click();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'mobile layout must fit screen');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:path.join(dir,'certificate-community-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:1100});
 await page.getByRole('button',{name:'Certificate templates',exact:true}).click();
 await page.getByRole('button',{name:'Preview with sample details',exact:true}).click();
 await page.getByRole('button',{name:'Save new template version',exact:true}).click();await page.getByText('Template saved. Choose it under Attendance & issuance.').waitFor();assert(saved);
 await page.getByRole('button',{name:'Attendance & issuance',exact:true}).last().click();
 await page.locator('select').nth(0).selectOption(id);await page.locator('select').nth(1).selectOption(id);
 await page.getByLabel('Zoom attendance CSV',{exact:true}).setInputFiles('public/samples/zoom-attendance-example.csv');
 await page.getByRole('button',{name:'Import for review',exact:true}).click();
 const issue=page.getByRole('button',{name:'Issue 1 certificates',exact:true});await issue.waitFor();assert(await issue.isDisabled());
 await page.getByLabel(/I reviewed these attendees/).check();await issue.click();await page.getByText(/1 new certificates issued/).waitFor();assert(issued);
 assert.deepEqual(errors,[]);
 console.log('PASS browser template preview/save, CSV review, explicit issuance confirmation, sandbox rendering and actual PDF download.');console.log('Visual artifacts: '+dir);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
