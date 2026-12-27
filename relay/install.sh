#!/usr/bin/env bash
# Toza zaxira ko'prigi: chet eldagi (Rossiyadan tashqari) oddiy VPS'ni Telegram'ga ko'prik qiladi.
# Ubuntu 22.04/24.04 yoki Debian 12, root sifatida:  curl -fsSL <shu fayl manzili> | bash   yoki   bash install.sh [domen]
# Domen berilmasa <ip>.sslip.io ishlatiladi (bepul, sotib olish shart emas). Oxirida Railway'ga qo'shiladigan manzilni yozadi.
# Ikki xizmat o'rnatiladi:
#  1) xabarlar va fayllar uchun ko'prik (nginx). Faqat Telegram'ning web serverlariga (kws1..5) o'tkazadi: ochiq proksi emas;
#  2) qo'ng'iroqlar uchun TURN server (coturn). Login har 3 soatda yangilanadi va 12 soat yashaydi (/turn.json), doimiy parol hech qayerda chiqmaydi.
# Ichidagi ma'lumot MTProto bilan shifrlangan: server xabarlarni o'qiy olmaydi. Kirish jurnali yozilmaydi.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "root sifatida ishga tushiring (sudo bash install.sh)"; exit 1; }

IP=$(curl -4 -fsS https://api.ipify.org || curl -4 -fsS https://ifconfig.me)
DOMAIN="${1:-${IP//./-}.sslip.io}"
echo "== Toza ko'prigi: $DOMAIN (IP $IP)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q nginx certbot python3-certbot-nginx ufw coturn openssl cron >/dev/null

cat > /etc/nginx/sites-available/toza-relay <<CONF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    access_log off;
    location = / { return 200 "toza relay ok\n"; add_header Content-Type text/plain; }
    location ~ "^/tzws/(?<tzh>[a-z]{0,2}ws[1-5](-1)?)/(?<tzp>apiws(_test)?(_premium)?)\$" {
        resolver 1.1.1.1 8.8.8.8 valid=300s ipv6=off;
        resolver_timeout 5s;
        proxy_pass https://\$tzh.web.telegram.org/\$tzp;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$tzh.web.telegram.org;
        proxy_ssl_server_name on;
        proxy_ssl_name \$tzh.web.telegram.org;
        proxy_buffering off;
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
    }
    # Toza qo'ng'iroq uchun vaqtinchalik TURN loginini shu yerdan oladi (toza-turn-cred yozadi)
    location = /turn.json { root /var/www/toza; default_type application/json; add_header Access-Control-Allow-Origin "*"; add_header Cache-Control "no-store"; }
    location / { return 404; }
}
CONF
ln -sf /etc/nginx/sites-available/toza-relay /etc/nginx/sites-enabled/toza-relay
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx || systemctl restart nginx

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw allow 3478 >/dev/null; ufw allow 5349/tcp >/dev/null; ufw allow 49160:49960/udp >/dev/null; ufw --force enable >/dev/null

# HTTPS sertifikati (Let's Encrypt, bepul, o'zi yangilanadi)
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect

# ---------------------------------------------------------------- qo'ng'iroqlar uchun TURN server
SECRET_FILE=/etc/toza-turn.secret
[ -s "$SECRET_FILE" ] || (umask 077; openssl rand -hex 32 > "$SECRET_FILE")
SECRET=$(cat "$SECRET_FILE")

# VPS ichki manzilda bo'lsa (AWS, Google Cloud, ba'zi arzon VPS'lar), tashqi manzilni aytamiz
LOCAL_IP=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
EXTERNAL=""; [ "$LOCAL_IP" = "$IP" ] || EXTERNAL="external-ip=$IP/$LOCAL_IP"

cat > /etc/turnserver.conf <<CONF
listening-port=3478
tls-listening-port=5349
$EXTERNAL
min-port=49160
max-port=49960
fingerprint
use-auth-secret
static-auth-secret=$SECRET
realm=$DOMAIN
cert=/etc/coturn-certs/fullchain.pem
pkey=/etc/coturn-certs/privkey.pem
# bitta qo'ng'iroq oqimi ko'pi bilan ~4 Mbit/s, bir vaqtda ko'pi bilan 300 ta ulanish
max-bps=500000
total-quota=300
no-cli
no-multicast-peers
simple-log
log-file=/dev/null
# serverning o'ziga va ichki tarmoqqa yo'l yo'q
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
CONF
chown root:turnserver /etc/turnserver.conf; chmod 640 /etc/turnserver.conf
[ -f /etc/default/coturn ] && sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn

# coturn sertifikatni o'zi o'qiy olmaydi (faqat root): har yangilanganda nusxa beramiz
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/toza-turn.sh <<HOOK
#!/bin/sh
set -e
mkdir -p /etc/coturn-certs
cp -L /etc/letsencrypt/live/$DOMAIN/fullchain.pem /etc/letsencrypt/live/$DOMAIN/privkey.pem /etc/coturn-certs/
chown -R turnserver:turnserver /etc/coturn-certs; chmod 750 /etc/coturn-certs; chmod 640 /etc/coturn-certs/*.pem
systemctl restart coturn
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/toza-turn.sh

# vaqtinchalik login (TURN REST API usuli: muddat + HMAC). Ilova uni https://$DOMAIN/turn.json dan oladi
cat > /usr/local/bin/toza-turn-cred <<'CRED'
#!/bin/sh
# toza-turn-cred <domen> <chiqish fayli> [maxfiy kalit fayli]
set -eu
secret=$(cat "${3:-/etc/toza-turn.secret}")
exp=$(( $(date +%s) + 43200 ))
user="$exp:toza"
pass=$(printf %s "$user" | openssl dgst -sha1 -hmac "$secret" -binary | base64)
tmp="$2.tmp"
printf '{"urls":["turn:%s:3478?transport=udp","turn:%s:3478?transport=tcp","turns:%s:5349?transport=tcp"],"username":"%s","credential":"%s","exp":%s}\n' "$1" "$1" "$1" "$user" "$pass" "$exp" > "$tmp"
chmod 644 "$tmp"; mv "$tmp" "$2"
CRED
chmod +x /usr/local/bin/toza-turn-cred
mkdir -p /var/www/toza
echo "17 */3 * * * root /usr/local/bin/toza-turn-cred $DOMAIN /var/www/toza/turn.json" > /etc/cron.d/toza-turn
/usr/local/bin/toza-turn-cred "$DOMAIN" /var/www/toza/turn.json
systemctl enable coturn >/dev/null 2>&1 || true
/etc/letsencrypt/renewal-hooks/deploy/toza-turn.sh

sleep 1
if curl -fsS "https://$DOMAIN/" >/dev/null; then
  echo
  echo "== TAYYOR. Railway -> Toza xizmati -> Variables -> TOZA_RELAYS ga shuni yozing (bir nechta bo'lsa bo'sh joy bilan):"
  echo "   $DOMAIN"
  echo "   so'ng Redeploy. Tekshirish: https://$DOMAIN/ -> «toza relay ok»"
  systemctl is-active -q coturn && curl -fsS "https://$DOMAIN/turn.json" >/dev/null && echo "== Qo'ng'iroqlar uchun TURN ham ishlayapti (TOZA_RELAYS'dan boshqa hech narsa kerak emas)." \
    || echo "Ogohlantirish: qo'ng'iroq serveri (coturn) ishga tushmadi: journalctl -u coturn -n 30"
else
  echo "Ogohlantirish: https://$DOMAIN/ ochilmadi. 80 va 443 portlar ochiqligini (VPS panelidagi firewall) tekshiring."
fi
