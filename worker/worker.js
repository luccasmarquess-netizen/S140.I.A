/**
 * S-140 Proxy Worker — com rate limiting
 * 60 requisições por IP por hora.
 */

const ALLOWED_HOSTS = ['wol.jw.org', 'www.jw.org'];
const rateMap = new Map();
const RATE_LIMIT = 60;
const RATE_WINDOW = 3600;

function checkRateLimit(ip) {
  const now = Math.floor(Date.now() / 1000);
  const entry = rateMap.get(ip) || { count: 0, reset: now + RATE_WINDOW };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + RATE_WINDOW; }
  entry.count++;
  rateMap.set(ip, entry);
  return { allowed: entry.count <= RATE_LIMIT, remaining: Math.max(0, RATE_LIMIT - entry.count), reset: entry.reset };
}

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return new Response(JSON.stringify({ error: 'Muitas requisições. Tente novamente em alguns minutos.' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(rate.reset - Math.floor(Date.now() / 1000)) }
    });
  }

  const url = new URL(request.url);
  const targetUrl = url.searchParams.get('url');
  if (!targetUrl) return new Response(JSON.stringify({ error: 'url param required' }), { status: 400, headers: corsHeaders });

  let parsed;
  try { parsed = new URL(targetUrl); } catch(e) { return new Response(JSON.stringify({ error: 'URL inválida' }), { status: 400, headers: corsHeaders }); }
  if (!ALLOWED_HOSTS.includes(parsed.hostname)) return new Response(JSON.stringify({ error: 'Host não permitido' }), { status: 403, headers: corsHeaders });

  try {
    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
    });
    const html = await resp.text();
    return new Response(JSON.stringify({ contents: html, status: resp.status }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
}
