import {createClient} from '@supabase/supabase-js';
import {settings} from '../../../lib/supabase/config';
export const dynamic='force-dynamic';
export default async function Verify({params}:{params:Promise<{id:string}>}){
 const {id}=await params;let certificate:any=null,failed=false;
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){
  const {url,key}=settings();const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc('verify_attendance_certificate',{p_id:id});failed=!!error;certificate=data?.[0];
 }
 return <main style={{maxWidth:720,margin:'60px auto',padding:32}}><div className="smallcap">TECHADEMY · CERTIFICATE VERIFICATION</div><h1>{failed?'Verification unavailable':certificate?'Verified attendance certificate':'Certificate not found'}</h1>{certificate?<div className="card"><h2>{certificate.learner_name}</h2><p>Attended <strong>{certificate.webinar_title}</strong></p><p>Webinar date: {new Date(certificate.webinar_date).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</p><p>Issued: {new Date(certificate.issued_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</p><p className="tiny">Certificate ID: {certificate.id}</p><p>This confirms attendance, not a qualification or assessment result.</p></div>:<p>{failed?'Please try again later.':'Check the complete verification link or contact the issuer.'}</p>}<a href="/">Go to community</a></main>;
}
