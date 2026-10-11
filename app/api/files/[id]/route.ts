import {env} from 'cloudflare:workers';
import {authenticated} from '../../../../lib/supabase/server';
import {z} from 'zod';
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 try{
 const {db}=await authenticated(),id=z.string().uuid().parse((await params).id);
 const {data:f,error}=await db.from('files').select('*').eq('id',id).eq('status','ready').single();
 if(error||!f)return new Response('Not found',{status:404});
 const object=await ((env as any).UPLOADS as R2Bucket).get(f.object_key);if(!object)return new Response('Not found',{status:404});
 const name=f.filename.replace(/[^a-zA-Z0-9._ -]/g,'_');
 return new Response(object.body,{headers:{'Content-Type':f.mime,'Content-Length':String(object.size),'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Disposition':(f.mime==='application/pdf'?'attachment':'inline')+'; filename="'+name+'"'}});
 }catch{return new Response('Forbidden',{status:403})}
}
