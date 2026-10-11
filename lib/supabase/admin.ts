import {createClient} from '@supabase/supabase-js';
import {env} from 'cloudflare:workers';
import {settings} from './config';
export function adminClient(){
 const key=(env as unknown as Record<string,string>).SUPABASE_SERVICE_ROLE_KEY;
 if(!key)throw Error('Server service role key is not configured.');
 return createClient(settings().url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
