import {serverClient} from '../../../lib/supabase/server';
import {settings} from '../../../lib/supabase/config';
export async function GET(req:Request){
 const code=new URL(req.url).searchParams.get('code'),db=await serverClient();
 if(code){const {error}=await db.auth.exchangeCodeForSession(code);if(!error)return Response.redirect(settings().site+'/',303)}
 return Response.redirect(settings().site+'/login?error=invalid_link',303);
}
