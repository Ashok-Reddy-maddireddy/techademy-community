'use client';
import {useEffect,useRef,useState} from 'react';
import {browserClient} from '../../lib/supabase/browser';
export default function Login({config}:{config:{url:string,key:string,turnstile:string,site:string}}){
 const [mode,M]=useState('login'),[name,N]=useState(''),[email,E]=useState(''),[password,P]=useState(''),[status,S]=useState(''),[busy,B]=useState(false),[token,T]=useState('');
 const captcha=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!config.turnstile)return;
  let widget:any,disposed=false;
  const mount=()=>{const t=(window as any).turnstile;if(!disposed&&captcha.current&&t)widget=t.render(captcha.current,{sitekey:config.turnstile,callback:T,'expired-callback':()=>T('')});};
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=mount;
  if((window as any).turnstile)mount();else document.head.appendChild(script);
  return ()=>{disposed=true;if(widget!==undefined)(window as any).turnstile?.remove(widget);script.remove()};
 },[config.turnstile]);
 useEffect(()=>{const p=new URLSearchParams(location.search);if(p.has('error'))S('The sign-in link expired or could not be verified. Request a new link.')},[]);
 async function submit(e:React.FormEvent){
  e.preventDefault();B(true);S('');
  try{
   const db=browserClient(config),options={captchaToken:token||undefined};
   let result;
   if(mode==='signup')result=await db.auth.signUp({email,password,options:{...options,data:{name},emailRedirectTo:config.site+'/auth/callback'}});
   else if(mode==='magic')result=await db.auth.signInWithOtp({email,options:{...options,shouldCreateUser:false,emailRedirectTo:config.site+'/auth/callback'}});
   else result=await db.auth.signInWithPassword({email,password,options});
   if(result.error)throw result.error;
   if(mode==='login'||('session' in result.data&&result.data.session))location.assign('/');
   else S('Check your email for the confirmation link. Magic links work for existing accounts.');
  }catch(e:any){S(e.message)}finally{B(false);(window as any).turnstile?.reset();T('')}
 }
 return <main style={{maxWidth:520,paddingTop:'8vh'}}><div className="brand"><span>◉</span> TECHADEMY</div><div className="card" style={{marginTop:30}}><h1>Learn together.</h1><p>Sign in to your learning community.</p><div className="tabs">{[['login','Sign in'],['signup','Create account'],['magic','Magic link']].map(([v,l])=><button key={v} className={mode===v?'active':''} onClick={()=>{M(v);S('')}}>{l}</button>)}</div><form onSubmit={submit}>{mode==='signup'&&<label>Name<input value={name} onChange={e=>N(e.target.value)} required maxLength={100}/></label>}<label>Email<input type="email" autoComplete="email" value={email} onChange={e=>E(e.target.value)} required/></label>{mode!=='magic'&&<label>Password<input type="password" minLength={12} autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>P(e.target.value)} required/></label>}<div ref={captcha} style={{margin:'20px 0'}}/><button className="primary" disabled={busy||!!config.turnstile&&!token}>{busy?'Please wait…':mode==='magic'?'Send sign-in link':mode==='signup'?'Create account':'Sign in'}</button><p role="status">{status}</p></form></div></main>
}
