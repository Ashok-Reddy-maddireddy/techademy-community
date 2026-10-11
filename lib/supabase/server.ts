import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {settings} from './config';
export async function serverClient(){
 const c=await cookies(),{url,key}=settings();
 return createServerClient(url,key,{cookies:{getAll:()=>c.getAll(),setAll:items=>{for(const i of items){try{c.set(i.name,i.value,i.options)}catch{/* middleware handles Server Component cookie refresh */}}}}});
}
export async function authenticated(){
 const db=await serverClient();
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user)throw new Error('UNAUTHENTICATED');
 const {data:profile,error:pe}=await db.from('profiles').select('*').eq('id',user.id).single();
 if(pe||!profile||profile.banned)throw new Error('FORBIDDEN');
 return {db,user,profile};
}
