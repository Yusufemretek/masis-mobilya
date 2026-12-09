// Supabase canlı tutma betiği.
// Ücretsiz planda proje 7 gün hareketsiz kalınca duraklatılır. Bu betik public.health_ping()
// fonksiyonunu çağırarak veritabanına küçük bir yazma yapar ve projeyi "aktif" tutar.
//
// Kullanım:  npm run health
// Bağlantı bilgisi SUPABASE_URL / SUPABASE_KEY ortam değişkenlerinden okunur
// (yerelde proje kökündeki .env, GitHub Actions'ta depo Secrets).
// Başarısız olursa çıkış kodu 1 olur (GitHub Actions / cron hatayı bildirir).

import path from 'node:path';
import { fileURLToPath } from 'node:url';

try { process.loadEnvFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env')); } catch { /* .env yok */ }

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_KEY;
if (!URL_ || !KEY) {
  console.error('SUPABASE_URL ve SUPABASE_KEY tanımlı değil (.env dosyası veya GitHub Secrets).');
  process.exit(1);
}
const TRIES = 3;
const TIMEOUT_MS = 20_000;

async function ping() {
  const res = await fetch(`${URL_}/rest/v1/rpc/health_ping`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (res.ok) return data;
  if (data?.code === 'PGRST202') {
    throw Object.assign(new Error('health_ping fonksiyonu yok: supabase/schema.sql SQL Editor\'de çalıştırılmamış.'), { fatal: true });
  }
  if (res.status === 540 || /paused/i.test(text)) {
    throw Object.assign(new Error('Proje duraklatılmış. Supabase panelinden "Restore project" ile tekrar açın.'), { fatal: true });
  }
  throw new Error(`HTTP ${res.status}: ${typeof data === 'string' ? data.slice(0, 200) : data?.message || JSON.stringify(data)}`);
}

const stamp = () => new Date().toISOString();

for (let i = 1; i <= TRIES; i++) {
  try {
    const r = await ping();
    console.log(`${stamp()} ✓ Supabase ayakta — son ping: ${r.last_ping}, toplam ping: ${r.ping_count}`);
    process.exit(0);
  } catch (err) {
    const msg = err.name === 'TimeoutError' ? `${TIMEOUT_MS / 1000} sn içinde yanıt gelmedi` : err.message;
    console.error(`${stamp()} ✗ Deneme ${i}/${TRIES}: ${msg}`);
    if (err.fatal || i === TRIES) process.exit(1);
    await new Promise((r) => setTimeout(r, 5000 * i));
  }
}
