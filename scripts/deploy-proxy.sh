#!/usr/bin/env bash
# Aracı sunucuyu (server.js + lib/) karego sunucusuna kurar / günceller.
# Supabase bilgileri ve izinli site adresleri yerel .env dosyasından sunucudaki /etc/masis-mobilya.env'e yazılır.
# Sunucuda yalnızca 127.0.0.1:3100'de dinler; dışarı nginx üzerinden açılır (deploy/nginx-masis-api.conf).
set -euo pipefail
cd "$(dirname "$0")/.."

SERVER="${MASIS_SERVER:-root@195.181.241.41}"
DIR=/opt/masis-mobilya

for k in SUPABASE_URL SUPABASE_KEY ALLOWED_ORIGINS; do
  grep -q "^$k=." .env || { echo "✗ .env içinde $k eksik"; exit 1; }
done

echo "→ Dosyalar yükleniyor ($SERVER:$DIR)"
ssh "$SERVER" "mkdir -p $DIR"
rsync -az --delete --relative server.js package.json lib/ "$SERVER:$DIR/"

echo "→ Ayarlar ve servis"
grep -E '^(SUPABASE_URL|SUPABASE_KEY|ALLOWED_ORIGINS)=' .env | ssh "$SERVER" "umask 077 && cat > /etc/masis-mobilya.env"
scp -q deploy/masis-proxy.service "$SERVER:/etc/systemd/system/masis-proxy.service"
ssh "$SERVER" "systemctl daemon-reload && systemctl enable -q masis-proxy && systemctl restart masis-proxy"

echo "→ Kontrol"
sleep 2
ssh "$SERVER" 'systemctl is-active masis-proxy && curl -s -X POST "http://127.0.0.1:3100/sb/auth/v1/token?grant_type=password" -H "content-type: application/json" -d "{\"email\":\"kontrol@ornek.com\",\"password\":\"x\"}"' \
  | tee /dev/stderr | grep -q invalid_credentials && echo && echo "✓ Aracı sunucu çalışıyor ve Supabase'e ulaşıyor."
