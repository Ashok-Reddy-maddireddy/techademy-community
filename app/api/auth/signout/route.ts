import {serverClient} from '../../../../lib/supabase/server';
import {settings} from '../../../../lib/supabase/config';
export async function POST(req:Request){
 if(req.headers.get('origin')!==settings().site)return new Response('Forbidden',{status:403});
 await (await serverClient()).auth.signOut();return Response.json({ok:true});
}
