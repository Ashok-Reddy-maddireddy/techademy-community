import {env} from 'cloudflare:workers';
import {AwsClient} from 'aws4fetch';
import {z} from 'zod';
import {authenticated} from '../../../lib/supabase/server';
import {adminClient} from '../../../lib/supabase/admin';
import {settings} from '../../../lib/supabase/config';
import {uploadLimits} from '../../../lib/uploads';
export async function POST(req:Request){
 try{
 if(req.headers.get('origin')!==settings().site)return Response.json({error:'Forbidden'},{status:403});
 const {db,user}=await authenticated();
 const b=z.object({filename:z.string().min(1).max(200),mime:z.enum(['image/jpeg','image/png','image/webp','application/pdf']),size:z.number().int().positive(),space:z.string().uuid().nullable().default(null)}).parse(await req.json());
 if(b.size>uploadLimits[b.mime])return Response.json({error:'Images are limited to 5 MB; PDFs to 10 MB.'},{status:400});
 const {data:allowed,error:permission}=await db.rpc('can_space',{s:b.space});if(permission||!allowed)return Response.json({error:'Space unavailable'},{status:403});
 const e=env as unknown as Record<string,any>;
 const limit=await e.UPLOAD_LIMITER?.limit({key:user.id});if(!limit?.success)return Response.json({error:'Upload limit reached or limiter not configured.'},{status:429});
 const key='pending/'+user.id+'/'+crypto.randomUUID();
 const admin=adminClient();
 const {data:file,error}=await admin.from('files').insert({owner:user.id,object_key:key,filename:b.filename,mime:b.mime,size_bytes:b.size,space_id:b.space}).select('id').single();if(error)throw error;
 const aws=new AwsClient({accessKeyId:e.R2_ACCESS_KEY_ID,secretAccessKey:e.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
 const url='https://'+e.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com/'+e.R2_BUCKET_NAME+'/'+key+'?X-Amz-Expires=300';
 const signed=await aws.sign(url,{method:'PUT',headers:{'Content-Type':b.mime,'Content-Length':String(b.size)},aws:{signQuery:true,allHeaders:true}});
 return Response.json({id:file.id,url:signed.url,headers:{'Content-Type':b.mime}},{headers:{'Cache-Control':'no-store'}});
 }catch(e:any){return Response.json({error:e.message==='UNAUTHENTICATED'?'Sign in first.':'Upload could not be prepared.'},{status:e instanceof z.ZodError?400:403})}
}
