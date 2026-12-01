#!/usr/bin/env bash
# Toza zaxira ko'prigi: chet eldagi (Rossiyadan tashqari) oddiy VPS'ni Telegram'ga ko'prik qiladi.
# Ubuntu 22.04/24.04 yoki Debian 12, root sifatida:  curl -fsSL <shu fayl manzili> | bash   yoki   bash install.sh [domen]
# Domen berilmasa <ip>.sslip.io ishlatiladi (bepul, sotib olish shart emas). Oxirida Railway'ga qo'shiladigan manzilni yozadi.
# Ko'prik faqat Telegram'ning web serverlariga (kws1..5) o'tkazadi: boshqa saytlarga ochiq proksi emas.
# Ichidagi ma'lumot MTProto bilan shifrlangan: server xabarlarni o'qiy olmaydi. Kirish jurnali yozilmaydi.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "root sifatida ishga tushiring (sudo bash install.sh)"; exit 1; }

IP=$(curl -4 -fsS https://api.ipify.org || curl -4 -fsS https://ifconfig.me)
DOMAIN="${1:-${IP//./-}.sslip.io}"
echo "== Toza ko'prigi: $DOMAIN (IP $IP)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q nginx certbot python3-certbot-nginx ufw >/dev/null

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
    location / { return 404; }
}
CONF
ln -sf /etc/nginx/sites-available/toza-relay /etc/nginx/sites-enabled/toza-relay
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx || systemctl restart nginx

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null

# HTTPS sertifikati (Let's Encrypt, bepul, o'zi yangilanadi)
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect

sleep 1
if curl -fsS "https://$DOMAIN/" >/dev/null; then
  echo
  echo "== TAYYOR. Railway -> Toza xizmati -> Variables -> TOZA_RELAYS ga shuni yozing (bir nechta bo'lsa bo'sh joy bilan):"
  echo "   $DOMAIN"
  echo "   so'ng Redeploy. Tekshirish: https://$DOMAIN/ -> «toza relay ok»"
else
  echo "Ogohlantirish: https://$DOMAIN/ ochilmadi. 80 va 443 portlar ochiqligini (VPS panelidagi firewall) tekshiring."
fi
