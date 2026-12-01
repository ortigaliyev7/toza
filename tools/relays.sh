#!/bin/sh
# Zaxira ko'priklar ro'yxati /toza-relays.json (konteyner ishga tushganda). Ilovalar har ochilganda shu faylni o'qiydi,
# shuning uchun ko'prik qo'shish/almashtirish uchun ilovani yangilash shart emas: Railway Variables -> TOZA_RELAYS -> Redeploy.
# TOZA_RELAYS: ko'prik serverlar domenlari, bo'sh joy yoki vergul bilan (masalan: "relay1.toza.uz 5-6-7-8.sslip.io").
# Ko'prik serverni o'rnatish: relay/README.md. Toza serverining o'zi har doim ko'prik sifatida ham ishlaydi (bu ro'yxatsiz ham).
set -eu
out=/usr/share/nginx/html/toza-relays.json
list=""
for r in $(echo "${TOZA_RELAYS:-}" | tr ',' ' '); do
  h=$(echo "$r" | sed -E 's#^(wss|https)://##; s#/+$##' | tr 'A-Z' 'a-z')
  echo "$h" | grep -Eq '^[a-z0-9.-]+(:[0-9]{1,5})?$' || { echo "toza: TOZA_RELAYS: yaroqsiz manzil tashlandi: $r"; continue; }
  list="${list:+$list,}\"wss://$h\""
done
printf '{"relays":[%s]}\n' "$list" > "$out"
echo "toza: zaxira ko'priklar: ${list:-yo'q (faqat Toza serveri)}"
