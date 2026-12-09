# Masis Mobilya — Stok, Müşteri ve Gelir-Gider Takibi

Telefon ve bilgisayardan kullanılabilen, şifreyle korunan işletme takip uygulaması.

## Neler var?

| Bölüm | Ne işe yarar |
|---|---|
| **Özet** | Bu ayın geliri, gideri, net kârı, toplam alacak, teslimat bekleyenler, kritik stok, son 12 ay grafiği |
| **Stok** | Ürün ekleme/düzenleme, stok girişi-çıkışı, kritik stok uyarısı, stok hareket geçmişi. Mal alımı istenirse otomatik gider olarak yazılır |
| **Satışlar** | Çok ürünlü satış, indirim, kapora/peşinat, sonradan ödeme alma (taksit), teslimat durumu. Satış stoktan otomatik düşer |
| **Müşteriler** | İletişim bilgileri, alışveriş geçmişi, kalan borç, tek dokunuşla arama / WhatsApp |
| **Gelir-Gider** | Aylık gelir-gider listesi, kategori dağılımı, 12 aylık grafik, elle gelir/gider ekleme (kira, maaş, nakliye…) |
| **WhatsApp** | Seçilen müşterilere isimle kişiselleştirilmiş toplu mesaj (sırayla wa.me bağlantıları) |
| **Ayarlar** | Şifre değiştirme, tüm verilerin yedeğini indirme |

**Nasıl hesaplanır?**
- **Gelir** = gerçekten alınan paralar (satış anında alınan ödeme + sonradan yapılan tahsilatlar + elle girilen gelirler).
- **Alacak** = sat## Mimari

- **Veritabanı ve giriş:** Supabase (Postgres + Auth).
- **Sunucu (`server.js`):** `public/` klasöründeki siteyi sunar ve tarayıcıdan gelen `/sb/...` isteklerini Supabase'e iletir (`lib/supabase-proxy.mjs`). Ek paket gerektirmez.
- **Supabase adresi ve anahtarı tarayıcıya hiç gitmez.** Yalnızca sunucudaki ortam değişkenlerinde durur: yerelde `.env` dosyası, GitHub'da depo Secrets. Bu yüzden GitHub'daki kodda da yer almaz.
- Vekil sunucu yalnızca uygulamanın kullandığı istekleri geçirir: giriş, oturum yenileme, çıkış, şifre değiştirme ve `api_*` fonksiyonları. Kayıt olma, tablo okuma gibi diğer tüm istekleri reddeder.
- Tablolar `masis` şemasındadır ve API'ye kapalıdır. Her `api_*` fonksiyonu, giriş yapan hesabın yönetici olup olmadığını kontrol eder.

## Kurulum (bir kez)

1. **Veritabanı:** Supabase paneli → *SQL Editor* → *New query* → `supabase/schema.sql` dosyasının tamamını yapıştırıp **Run**. (Tekrar çalıştırmak güvenlidir, veri silmez.)
2. **Kullanıcı:** *Authentication → Users → Add user → Create new user*. E-posta ve şifre girin, **Auto Confirm User** işaretli olsun.
3. **Kayıtları kapatın:** *Authentication → Sign In / Providers* → **Allow new users to sign up** kapalı olsun. Yabancı biri hesap açsa bile veriye erişemez, ama kapalı tutmak daha temizdir.
4. Siteyi açıp bu hesapla giriş yapın. **İlk giriş yapan hesap otomatik olarak yönetici olur.** Sonradan başka hesap açılsa bile yetkisi olmaz.

Başka bir hesaba da yetki vermek için SQL Editor'de:

```sql
insert into masis.admins (user_id) select id from auth.users where email = 'kisi@ornek.com';
```

## Yerelde çalıştırma

Gereksinim: Node.js 20.12+ (paket kurulmaz).

```bash
cp .env.example .env   # SUPABASE_URL ve SUPABASE_KEY değerlerini doldurun
npm start
```

Tarayıcıda `http://localhost:3000` adresini açın.

## İnternete açma

Site artık küçük bir Node sunucusuyla çalışır; çünkü Supabase bilgilerini gizleyen vekil sunucu bu. Render, Railway, Fly.io ya da bir VPS kullanılabilir:

- Başlatma komutu: `npm start`
- Ortam değişkenleri: `SUPABASE_URL`, `SUPABASE_KEY` (ve barındırma servisi istiyorsa `PORT`)

HTTPS bu servislerde otomatik gelir. VPS'te önüne Caddy konabilir.

## Yedekleme

- Ayarlar → **Yedeği indir** ile tüm veriler JSON olarak indirilir. Ayda bir alınması önerilir.
- Supabase ücretsiz planda otomatik yedek tutmaz. Ücretli planda panelden günlük yedekler alınabilir.
- Not: Ücretsiz planda proje **1 hafta hiç kullanılmazsa duraklatılır**. Panelden tek tıkla tekrar açılır, veriler kaybolmaz. Bunu önlemek için aşağıdaki canlı tutma betiği var.

## Supabase'i canlı tutma

`npm run health` komutu (`.env` dosyasını okur) veritabanındaki `health_ping()` fonksiyonunu çağırır. Bu fonksiyon tek satırlık bir sayacı günceller, böylece proje "aktif" sayılır. Hata olursa çıkış kodu 1 olur.

- **GitHub Actions (önerilen):** `.github/workflows/supabase-keepalive.yml` her gün 09:17'de (Türkiye saati) otomatik çalışır. Bağlantı bilgisini depo ayarlarındaki *Settings → Secrets and variables → Actions* altında bulunan `SUPABASE_URL` ve `SUPABASE_KEY` gizli değişkenlerinden alır. Başarısız olursa GitHub e-posta ile bildirir. *Actions* sekmesinden elle de çalıştırılabilir.
- **Kendi bilgisayarında (cron):** `crontab -e` ile şu satırı ekle:
  `17 9 * * * cd /proje/yolu && node scripts/healthcheck.mjs >> health.log 2>&1`


sındadır. Bu dosyayı kopyalamak tam yedektir.
- Ayarlar → **Yedeği indir** ile JSON yedek de alınabilir.

## Telefona uygulama gibi ekleme

Telefonda siteyi açın, tarayıcı menüsünden **“Ana ekrana ekle”** seçeneğine dokunun.
