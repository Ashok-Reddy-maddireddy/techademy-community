import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
import {settings} from './lib/supabase/config';
export async function proxy(request:NextRequest){
 let response=NextResponse.next({request});
 const {url,key}=settings();
 const db=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll:changes=>{
  for(const c of changes)request.cookies.set(c.name,c.value);
  response=NextResponse.next({request});
  for(const c of changes)response.cookies.set(c.name,c.value,c.options);
 }}});
 await db.auth.getUser();
 response.headers.set('Cache-Control','private, no-store');
 response.headers.set('X-Content-Type-Options','nosniff');
 response.headers.set('Referrer-Policy','strict-origin-when-cross-origin');
 return response;
}
export const config={matcher:['/','/certificates','/login','/auth/:path*','/api/:path*']};
