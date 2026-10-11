import Community from './community';
import {serverClient} from '../lib/supabase/server';
import {settings} from '../lib/supabase/config';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page(){
 const db=await serverClient();const {data:{user}}=await db.auth.getUser();
 if(!user)redirect('/login');
 const {url,key}=settings();
 return <Community config={{url,key}}/>;
}
