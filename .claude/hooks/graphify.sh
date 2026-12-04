#!/usr/bin/env bash
# Graphify ("umumiy miya") uchun Claude Code hook o'rami.
# graphify o'rnatilmagan bo'lsa, hech narsa qilmaydi — sessiyani to'xtatmaydi.
#   start          sessiya boshida: (bulutda) graphify'ni o'rnatadi va grafni yangilaydi
#   search|read|compact   graphify hook-guard'ga uzatiladi
GRAPHIFY_VERSION="0.9.121"
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" 2>/dev/null || exit 0

if [ "$1" = "start" ]; then
  if ! command -v graphify >/dev/null 2>&1; then
    # Faqat Claude Code bulut sessiyasida avtomatik o'rnatamiz.
    [ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
    pip install -q "graphifyy==$GRAPHIFY_VERSION" >/dev/null 2>&1 \
      || python3 -m pip install -q "graphifyy==$GRAPHIFY_VERSION" >/dev/null 2>&1 \
      || exit 0
    command -v graphify >/dev/null 2>&1 || exit 0
  fi
  # Faqat AST: API kaliti va token sarflamaydi, ~3 soniya.
  graphify update . >/dev/null 2>&1 || true
  exit 0
fi

command -v graphify >/dev/null 2>&1 || exit 0
exec graphify hook-guard "$@"
