import { createSupabaseContext } from 'npm:@supabase/server@1';
import { refreshFeeds } from '../_shared/calendar_feed_refresh.mjs';

const ALLOWED_ORIGINS = new Set([
  'https://lexbnb.space',
  'https://www.lexbnb.space',
  'http://127.0.0.1',
  'http://localhost'
]);

function allowedOrigin(rawOrigin: string | null) {
  if (!rawOrigin) return null;
  try {
    const url = new URL(rawOrigin);
    const base = `${url.protocol}//${url.hostname}`;
    return ALLOWED_ORIGINS.has(base) ? rawOrigin : null;
  } catch (_error) {
    return null;
  }
}

function response(origin: string | null, body: Record<string, unknown>, status = 200) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Vary': 'Origin'
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get('Origin');
  const origin = allowedOrigin(requestOrigin);
  if (requestOrigin && !origin) return response(null, { code: 'ORIGIN_NOT_ALLOWED' }, 403);
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin || 'https://lexbnb.space',
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
      }
    });
  }
  if (req.method !== 'POST') return response(origin, { code: 'METHOD_NOT_ALLOWED' }, 405);

  const { data: ctx, error: authError } = await createSupabaseContext(req, { auth: 'user' });
  if (authError || !ctx) return response(origin, { code: 'UNAUTHORIZED' }, authError?.status || 401);

  let input: unknown;
  try {
    input = await req.json();
  } catch (_error) {
    return response(origin, { code: 'INVALID_JSON' }, 400);
  }

  try {
    const result = await refreshFeeds(input, {
      fetchImpl: fetch,
      // Yetki RLS'tedir (phase143): calendar_feeds'i yalniz isletmenin yonetimi okur.
      listFeeds: async (tenantId: string) => {
        const { data, error } = await ctx.supabase
          .from('calendar_feeds')
          .select('id,feed_url,ics_hash,last_status,last_fetched_at')
          .eq('tenant_id', tenantId)
          .eq('is_active', true);
        if (error) throw error;
        return data;
      },
      updateFeed: async (id: string, feedUrl: string, patch: Record<string, unknown>) => {
        const { error } = await ctx.supabaseAdmin
          .from('calendar_feeds')
          .update(patch)
          .eq('id', id)
          .eq('feed_url', feedUrl);
        if (error) throw error;
      }
    });
    return response(origin, result);
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error);
    if (message === 'INVALID_REQUEST') return response(origin, { code: message }, 422);
    console.error('sync-calendar-feeds failed', { code: 'CALENDAR_REFRESH_INTERNAL' });
    return response(origin, { code: 'CALENDAR_REFRESH_INTERNAL' }, 500);
  }
});
