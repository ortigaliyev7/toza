# Toza — Claude uchun eslatma

Foydalanuvchi o'zbek tilida yozadi; javoblar o'zbek tilida.

## Telefonda tekshirish

- `overlay/` yoki `patches/` o'zgarsa, PR ochishdan oldin `telefonda-tekshir` skill'ini bajaring (`.claude/skills/telefonda-tekshir/`): `cd tests/phone && npx playwright test`, keyin `tests/phone/screens/` dagi skrinshotlarni ko'ring.
- Telefonga tegishli yangi imkoniyat yoki tuzatilgan xato uchun `tests/phone/specs/` ga sinov qo'shing.

## graphify: o'rnatish va qanday ishlaydi

- `graphify-out/` (graph.json, GRAPH_REPORT.md) commit qilinmaydi: parallel PR'lar bir-biriga konflikt bermasligi uchun har sessiya boshida qayta quriladi.
- Bulut sessiyasida `.claude/hooks/graphify.sh start` (SessionStart hook) `graphifyy` paketini o'rnatadi va `graphify update .` ishlatadi (faqat AST, API kaliti va token sarflamaydi, ~3 soniya).
- Kompyuterda: bir marta `pip install graphifyy==0.9.121`, keyin hook'lar o'zi ishlaydi. graphify o'rnatilmagan bo'lsa, hook'lar jim o'tib ketadi.
- Skill: `.claude/skills/graphify/` (`/graphify` buyrug'i). Versiyani yangilash: paketni yangilab, `graphify install --platform claude` va `~/.claude/skills/graphify`ni shu papkaga nusxalash.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
