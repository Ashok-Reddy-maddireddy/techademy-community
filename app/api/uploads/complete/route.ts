import {env} from 'cloudflare:workers';
import {z} from 'zod';
import {authenticated} from '../../../../lib/supabase/server';
import {adminClient} from '../../../../lib/supabase/admin';
import {settings} from '../../../../lib/supabase/config';
import {uploadLimits,validSignature} from '../../../../lib/uploads';
export async function POST(req:Request){
 try{
 if(req.headers.get('origin')!==settings().site)return Response.json({error:'Forbidden'},{status:403});
 const {user}=await authenticated(),{id}=z.object({id:z.string().uuid()}).parse(await req.json()),db=adminClient();
 const {data:f,error}=await db.from('files').select('*').eq('id',id).eq('owner',user.id).single();
 if(error||!f)return Response.json({error:'Upload not found.'},{status:404});
 if(f.status==='ready')return Response.json({id,url:'/api/files/'+id});
 const bucket=(env as any).UPLOADS as R2Bucket;
 const head=await bucket.head(f.object_key);
 if(!head||head.size!==f.size_bytes||head.size>uploadLimits[f.mime]||head.httpMetadata?.contentType!==f.mime)throw Error('Invalid size or type');
 // Read a single immutable version. Never serve the key writable by the signed PUT URL.
 const object=await bucket.get(f.object_key,{onlyIf:{etagMatches:head.etag}});
 if(!object||!('body' in object))throw Error('Upload changed during validation');
 const bytes=new Uint8Array(await object.arrayBuffer());
 if(bytes.length!==f.size_bytes||!validSignature(f.mime,bytes))throw Error('Invalid file signature');
 const readyKey='ready/'+user.id+'/'+crypto.randomUUID();
 await bucket.put(readyKey,bytes,{httpMetadata:{contentType:f.mime}});
 const {data:updated,error:updateError}=await db.from('files').update({status:'ready',object_key:readyKey}).eq('id',id).eq('owner',user.id).eq('status','pending').select('id');
 if(updateError||!updated?.length){await bucket.delete(readyKey);if(updateError)throw updateError;}
 // Expiring pending/ keys are also cleaned by the bucket lifecycle rule.
 await bucket.delete(f.object_key);
 return Response.json({id,url:'/api/files/'+id});
 }catch{return Response.json({error:'The uploaded file did not pass size and type checks.'},{status:400})}
}
