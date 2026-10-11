import Login from './ui';
import {settings} from '../../lib/supabase/config';
export const dynamic='force-dynamic';
export default function Page(){const {url,key,turnstile,site}=settings();return <Login config={{url,key,turnstile,site}}/>}
