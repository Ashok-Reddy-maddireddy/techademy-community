import {env} from 'cloudflare:workers';
export function settings(){
 const e=env as unknown as Record<string,string>;
 const url=e.SUPABASE_URL, key=e.SUPABASE_PUBLISHABLE_KEY, site=e.SITE_URL;
 if(!url||!key||!site)throw new Error('Configure SITE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');
 return {url,key,site,turnstile:e.TURNSTILE_SITE_KEY||''};
}
