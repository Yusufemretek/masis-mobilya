// Supabase vekil sunucusu (proxy).
// Tarayıcı Supabase adresini ve anahtarını hiç görmez: istekler kendi sitemizin /sb/ yoluna gelir,
// burada Supabase'e iletilir ve anahtar sunucu tarafında eklenir.
// Yalnızca uygulamanın kullandığı uç noktalar geçirilir; diğer her istek reddedilir.
//
// Standart fetch API'si (Request/Response) kullanır: Node 20+, Cloudflare, Netlify, Vercel'de aynı şekilde çalışır.

const ALLOWED = [
  ['POST', /^\/auth\/v1\/token$/],          // giriş + oturum yenileme
  ['POST', /^\/auth\/v1\/logout$/],         // çıkış
  ['PUT', /^\/auth\/v1\/user$/],            // şifre değiştirme
  ['POST', /^\/rest\/v1\/rpc\/api_[a-z_]+$/], // uygulama fonksiyonları
];
const ALLOWED_GRANTS = new Set(['password', 'refresh_token']);
const MAX_BODY = 1_000_000;

const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

/**
 * @param {Request} request  gelen istek
 * @param {string} subpath   /sb sonrası yol, ör. "/auth/v1/token"
 * @param {{SUPABASE_URL?: string, SUPABASE_KEY?: string}} env
 */
export async function proxySupabase(request, subpath, env) {
  const base = (env.SUPABASE_URL || '').replace(/\/+$/, '');
  if (!base || !env.SUPABASE_KEY) return json(500, { message: 'Sunucu yapılandırması eksik (SUPABASE_URL / SUPABASE_KEY).' });

  if (!ALLOWED.some(([m, re]) => m === request.method && re.test(subpath))) {
    return json(404, { message: 'Bulunamadı.' });
  }
  const search = new URL(request.url).searchParams;
  if (subpath === '/auth/v1/token' && !ALLOWED_GRANTS.has(search.get('grant_type'))) {
    return json(400, { message: 'Geçersiz istek.' });
  }

  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY) return json(413, { message: 'İstek çok büyük.' });

  const headers = { apikey: env.SUPABASE_KEY, 'Content-Type': 'application/json' };
  const authz = request.headers.get('authorization');
  if (authz) headers.Authorization = authz;

  let res;
  try {
    res = await fetch(`${base}${subpath}${search.size ? `?${search}` : ''}`, {
      method: request.method,
      headers,
      body: body.byteLength ? body : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return json(502, { message: 'Veritabanına ulaşılamadı. Biraz sonra tekrar deneyin.' });
  }
  return new Response(res.status === 204 ? null : await res.arrayBuffer(), {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' },
  });
}
