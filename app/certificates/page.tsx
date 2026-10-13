import {redirect} from 'next/navigation';
import {authenticated} from '../../lib/supabase/server';
import Certificates from './client';
export const dynamic='force-dynamic';
export default async function Page(){
 let profile;
 try{({profile}=await authenticated())}catch(e){if(e instanceof Error&&e.message==='UNAUTHENTICATED')redirect('/login');throw e}
 return <Certificates admin={profile.role==='admin'} memberName={profile.name} role={profile.role}/>;
}
