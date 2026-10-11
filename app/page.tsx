import Community from './community';
import {loadCommunity} from '../lib/community-load';
import {settings} from '../lib/supabase/config';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){
 const {url,key,site}=settings();
 let initialData;
 try{initialData=await loadCommunity(new URL('/api/community?scope=feed',site));}
 catch(error){
  if(error instanceof Error&&error.message==='UNAUTHENTICATED')redirect('/login');
  throw error;
 }
 return <Community config={{url,key}} initialData={initialData}/>;
}
