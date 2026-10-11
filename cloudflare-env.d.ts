declare namespace Cloudflare {
 interface Env {
  SITE_URL:string;
  SUPABASE_URL:string;
  SUPABASE_PUBLISHABLE_KEY:string;
  SUPABASE_SERVICE_ROLE_KEY:string;
  TURNSTILE_SITE_KEY?:string;
  R2_ACCOUNT_ID:string;
  R2_ACCESS_KEY_ID:string;
  R2_SECRET_ACCESS_KEY:string;
  R2_BUCKET_NAME:string;
  UPLOADS:R2Bucket;
  UPLOAD_LIMITER:{limit(input:{key:string}):Promise<{success:boolean}>};
  // Legacy source files retained for rollback only. No deployed bindings use these.
  DB?:D1Database; BUCKET?:R2Bucket;
 }
}
