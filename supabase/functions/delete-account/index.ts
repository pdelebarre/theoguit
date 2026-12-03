// Deno Edge Function: deletes the calling user's account (progress row cascades).
import { createClient } from 'npm:@supabase/supabase-js@2';

// Public site origins; the ALLOWED_ORIGINS env var (comma-separated) overrides them.
const DEFAULT_ORIGINS = 'https://theoguit.netlify.app,http://localhost:5173,http://localhost:4173';
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') || DEFAULT_ORIGINS)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

async function handle(req: Request, cors: Record<string, string>): Promise<Response> {

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'POST') {
    return new Response(null, { status: 405, headers: { ...cors, Allow: 'POST, OPTIONS' } });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '');
  if (!jwt) {
    return new Response(null, { status: 401, headers: cors });
  }

  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await userClient.auth.getUser(jwt);
  if (error || !data.user) {
    return new Response(null, { status: 401, headers: cors });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { error: delError } = await admin.auth.admin.deleteUser(data.user.id);
  if (delError) {
    console.error('deleteUser failed:', delError.message);
    return new Response(null, { status: 500, headers: cors });
  }
  return new Response(null, { status: 204, headers: cors });
}

Deno.serve(async (req: Request): Promise<Response> => {
  const cors = corsHeaders(req.headers.get('Origin'));
  try {
    return await handle(req, cors);
  } catch (e) {
    console.error('delete-account failed:', e instanceof Error ? e.message : 'unknown');
    return new Response(null, { status: 500, headers: cors });
  }
});
