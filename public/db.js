// Supabase istemcisi (bağımlılıksız): oturum yönetimi + api_* fonksiyon çağrıları.
// İstekler aracı sunucunun sb/ yoluna gider; Supabase adresi ve anahtarı yalnızca orada durur (server.js).
import { API_BASE } from './config.js';

const BASE = API_BASE ? `${API_BASE.replace(/\/+$/, '')}/sb` : 'sb';

const STORE = 'masis.session';
let session = load();
let refreshing = null;

function load() {
  try { return JSON.parse(localStorage.getItem(STORE)) || null; } catch { return null; }
}
function save(s) {
  session = s;
  if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE);
}

export class AuthError extends Error {}

const AUTH_MSG = {
  invalid_credentials: 'E-posta veya şifre hatalı.',
  email_not_confirmed: 'E-posta adresi henüz onaylanmamış.',
  over_request_rate_limit: 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.',
  same_password: 'Yeni şifre eskisiyle aynı olamaz.',
  weak_password: 'Şifre çok zayıf. Daha uzun bir şifre seçin.',
  reauthentication_needed: 'Şifre değişikliği için yeniden doğrulama gerekiyor.',
};

async function authFetch(path, { method = 'POST', body, token } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/auth/v1/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error('Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin.'); }
  let data = null;
  try { data = await res.json(); } catch { /* boş yanıt */ }
  if (!res.ok) {
    // Sunucu geçici olarak yanıt veremiyorsa oturum geçersiz sayılmaz (yoksa kısa bir kesinti çıkış yaptırır)
    if (res.status >= 500) throw new Error(data?.message || 'Sunucuya ulaşılamadı. Biraz sonra tekrar deneyin.');
    if (res.status === 429) throw new Error(AUTH_MSG.over_request_rate_limit);
    const code = data?.error_code || data?.code || data?.error;
    throw new AuthError(AUTH_MSG[code] || data?.msg || data?.error_description || data?.message || 'Giriş işlemi başarısız.');
  }
  return data;
}

function store(data) {
  save({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    email: data.user?.email || session?.email || '',
  });
}

export const auth = {
  get email() { return session?.email || ''; },
  get signedIn() { return !!session?.refresh_token; },

  async signIn(email, password) {
    store(await authFetch('token?grant_type=password', { body: { email, password } }));
  },

  async signOut() {
    const token = session?.access_token;
    save(null);
    // scope=local: yalnızca bu cihaz çıkar; dükkandaki istasyonun oturumu açık kalır
    if (token) await authFetch('logout?scope=local', { token }).catch(() => {});
  },

  async refresh() {
    if (!session?.refresh_token) throw new AuthError('Oturum açmanız gerekiyor.');
    refreshing ??= authFetch('token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } })
      .then(store)
      .catch((e) => {
        if (!(e instanceof AuthError)) throw e; // internet kesintisi: oturum durur, sonra tekrar denenir
        save(null);
        throw new AuthError('Oturum süresi doldu, tekrar giriş yapın.');
      })
      .finally(() => { refreshing = null; });
    return refreshing;
  },

  async token() {
    if (!session) throw new AuthError('Oturum açmanız gerekiyor.');
    if (session.expires_at - 60 < Date.now() / 1000) await this.refresh();
    return session.access_token;
  },

  async changePassword(current, password) {
    // Mevcut şifreyi doğrula, sonra değiştir
    try { await authFetch('token?grant_type=password', { body: { email: session.email, password: current } }); }
    catch (e) { throw new Error(e.message === AUTH_MSG.invalid_credentials ? 'Mevcut şifre hatalı.' : e.message); }
    await authFetch('user', { method: 'PUT', token: await this.token(), body: { password } });
  },
};

// Veritabanındaki public.api_<name>(p jsonb) fonksiyonunu çağırır
export async function rpc(name, p = {}, retry = true) {
  const token = await auth.token();
  let res;
  try {
    res = await fetch(`${BASE}/rest/v1/rpc/api_${name}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p }),
    });
  } catch { throw new Error('Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin.'); }
  let data = null;
  try { data = await res.json(); } catch { /* boş yanıt */ }
  if (res.ok) return data;
  // JWT süresi dolmuş / geçersiz → bir kez yenileyip tekrar dene
  if (res.status === 401 && data?.code !== '28000' && retry) {
    await auth.refresh();
    return rpc(name, p, false);
  }
  if (data?.code === '28000') { save(null); throw new AuthError(data.message); }
  if (data?.code === 'PGRST202') throw new Error('Veritabanı kurulumu eksik: supabase/schema.sql çalıştırılmamış.');
  if (data?.code === 'P0001' || data?.code === '42501') throw new Error(data.message);
  if (res.status >= 500 && data?.message && !data?.code) throw new Error(data.message);
  console.error('Supabase hatası', res.status, data);
  throw new Error('Sunucu hatası oluştu.');
}
