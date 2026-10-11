import handler from 'vinext/server/fetch-handler';
export default {
 fetch(request:Request,env:Cloudflare.Env,ctx:ExecutionContext){return handler.fetch(request,env,ctx)},
 async scheduled(_event:ScheduledEvent,env:Cloudflare.Env,ctx:ExecutionContext){
  ctx.waitUntil((async()=>{
   // A read-only health check. It cannot guarantee a free project will not pause.
   if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Health check configuration missing');
   const res=await fetch(env.SUPABASE_URL+'/rest/v1/profiles?select=id&limit=1',{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}});
   console.log('Supabase health check',res.status);
   if(!res.ok)throw Error('Supabase health check failed');
  })());
 }
}
