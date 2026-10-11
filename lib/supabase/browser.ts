'use client';
import {createBrowserClient} from '@supabase/ssr';
let client:ReturnType<typeof createBrowserClient>|undefined;
export function browserClient(config?:{url:string,key:string}){
 if(!client){if(!config)throw Error('Missing public auth configuration');client=createBrowserClient(config.url,config.key);}
 return client;
}
