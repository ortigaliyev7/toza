// «Tezlik va qulaylik» yadrosi: nusxa, rasm kichraytirish, batareya, bir qo'l, ranglar, fonlar, vidjet havolalari, tebranish.
// Ishga tushirish: node --experimental-strip-types --test tests/qulay.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BG_DEF, SNAP_MAX_ROWS, bgAnimates, bgFor, cleanSnapRows, contrast, customPalette, extractPalette, initials, launchAction, launchPeer,
  pickAccent, reachOffset, reachSwipe, readableAccent, rgbOf, saverWanted, scaleHaptic, shrinkPlan, snapUsable
} from '../overlay/src/lib/toza/qulay-core.ts';

test('nusxa: faqat to\'g\'ri qatorlar, qisqartirilgan, 14 tagacha', () => {
  const rows = cleanSnapRows([
    {i: '123', n: '  Ali   Valiyev ', s: 'salom\nqalaysan', t: '12:30', u: '3', c: 9, m: 1},
    {i: 'abc', n: 'yomon id'},
    {i: '-100500', n: ''},
    {i: '-100200', n: 'Kanal', s: 'x'.repeat(500)},
    ...Array.from({length: 30}, (_, k) => ({i: String(k + 1), n: 'Chat ' + k}))
  ]);
  assert.equal(rows.length, SNAP_MAX_ROWS);
  assert.deepEqual(rows[0], {i: '123', n: 'Ali Valiyev', s: 'salom qalaysan', t: '12:30', u: '3', c: 2, m: 1});
  assert.equal(rows[1].i, '-100200');
  assert.equal(rows[1].s.length, 90);
});

test('nusxa: qulf, boshqa akkaunt yoki eski bo\'lsa ko\'rsatilmaydi', () => {
  const s = {v: 1, at: 1000, acc: 1, night: false, rows: [{i: '1', n: 'A', s: '', t: '', u: '', c: 0}]};
  assert.equal(snapUsable(s, {acc: 1, locked: false, now: 2000}), true);
  assert.equal(snapUsable(s, {acc: 2, locked: false, now: 2000}), false);
  assert.equal(snapUsable(s, {acc: 1, locked: true, now: 2000}), false);
  assert.equal(snapUsable(s, {acc: 1, locked: false, now: 1000 + 15 * 86400e3}), false);
  assert.equal(snapUsable(null, {acc: 1, locked: false, now: 0}), false);
});

test('bosh harflar', () => {
  assert.equal(initials('Avazbek Ortiqaliyev'), 'AO');
  assert.equal(initials('🔥 Toza 🔥 kanali'), 'TK');
  assert.equal(initials('🔥'), '•');
});

test('rasm kichraytirish rejasi', () => {
  assert.equal(shrinkPlan({type: 'image/jpeg', size: 500_000, w: 4000, h: 3000}), null, 'kichik fayl tegilmaydi');
  assert.equal(shrinkPlan({type: 'image/gif', size: 5_000_000, w: 4000, h: 3000}), null, 'GIF tegilmaydi');
  assert.deepEqual(shrinkPlan({type: 'image/jpeg', size: 5_000_000, w: 4000, h: 3000}), {w: 1600, h: 1200});
  assert.deepEqual(shrinkPlan({type: 'image/png', size: 2_000_000, w: 900, h: 1800}), {w: 800, h: 1600});
  assert.deepEqual(shrinkPlan({type: 'image/webp', size: 2_000_000, w: 1000, h: 800}), {w: 1000, h: 800}, 'o\'lchami katta emas: faqat siqiladi');
});

test('batareya tejash: chegara, zaryadlash va 5% zaxira', () => {
  const p = {mode: 'auto', at: 20};
  assert.equal(saverWanted(p, {level: 0.19, charging: false}, false), true);
  assert.equal(saverWanted(p, {level: 0.21, charging: false}, false), false);
  assert.equal(saverWanted(p, {level: 0.22, charging: false}, true), true, 'yoqilgan bo\'lsa 25% gacha turadi');
  assert.equal(saverWanted(p, {level: 0.26, charging: false}, true), false);
  assert.equal(saverWanted(p, {level: 0.05, charging: true}, true), false, 'zaryadlash boshlansa o\'chadi');
  assert.equal(saverWanted(p, null, false), false, 'batareya noma\'lum (iPhone)');
  assert.equal(saverWanted({mode: 'on', at: 20}, null, false), true);
  assert.equal(saverWanted({mode: 'off', at: 20}, {level: 0.01, charging: false}, false), false);
});

test('bir qo\'l: tushirish masofasi va imo-ishora', () => {
  assert.equal(reachOffset(800), 320);
  assert.equal(reachOffset(300), 180);
  assert.equal(reachOffset(2000), 420);
  assert.equal(reachSwipe(5, 60, 200), true);
  assert.equal(reachSwipe(80, 60, 200), false, 'yonga surish');
  assert.equal(reachSwipe(0, -60, 200), false, 'tepaga');
  assert.equal(reachSwipe(0, 60, 900), false, 'juda sekin');
});

test('rasmdan ranglar: asosiy rang topiladi, aksent to\'yingan', () => {
  const px = [];
  for(let k = 0; k < 7000; k++) px.push(240, 240, 240, 255);     // ko'p oq fon
  for(let k = 0; k < 3000; k++) px.push(220, 40, 60, 255);       // qizil
  for(let k = 0; k < 2000; k++) px.push(30, 90, 200, 255);       // ko'k
  const pal = extractPalette(px, 6);
  assert.ok(pal.length >= 3);
  const acc = pickAccent(pal);
  const [r, g, b] = rgbOf(acc);
  assert.ok(r > 150 && g < 100 && b < 120, 'aksent qizil bo\'lishi kerak: ' + acc);
  assert.equal(pickAccent(['#808080', '#F0F0F0']), '#0A84FF', 'kulrang rasmda Toza ko\'ki');
});

test('aksent oq va tungi fonda o\'qiladi (3:1)', () => {
  for(const c of ['#FFE680', '#A0FFA0', '#1020A0', '#202020']) {
    assert.ok(contrast(rgbOf(readableAccent(c, false)), [255, 255, 255]) >= 3, 'kunduzi ' + c);
    assert.ok(contrast(rgbOf(readableAccent(c, true)), [30, 31, 34]) >= 3, 'tunda ' + c);
  }
  const p = customPalette({accent: '#E03C50', tint: true}, false, {'background-color': '#F2F2F7', 'surface-color': '#FFFFFF'});
  assert.ok(p['primary-color'] && p['message-out-background-color'] && p['background-color'] && p['surface-color']);
  assert.equal(customPalette({accent: '#E03C50', tint: false}, true, {'background-color': '#151618'})['background-color'], undefined);
});

test('chat foni: chatga alohida, aks holda umumiy', () => {
  const p = {...BG_DEF, def: 'aurora', peers: {'42': 'stars', '7': 'image'}};
  assert.equal(bgFor(p, 42, false), 'stars');
  assert.equal(bgFor(p, '1', false), 'aurora');
  assert.equal(bgFor(p, 7, false), 'none', 'rasm yo\'q bo\'lsa');
  assert.equal(bgFor(p, 7, true), 'image');
  assert.equal(bgFor({def: 'boshqa', peers: {}}, 1, true), 'none');
  assert.equal(bgAnimates({hidden: false, saver: false, tier: 'full'}), true);
  assert.equal(bgAnimates({hidden: false, saver: true, tier: 'full'}), false);
  assert.equal(bgAnimates({hidden: false, saver: false, tier: 'lite'}), false);
  assert.equal(bgAnimates({hidden: true, saver: false, tier: 'full'}), false);
});

test('vidjet havolalari', () => {
  assert.equal(launchAction('?tz_app=play&tz_open=search'), 'search');
  assert.equal(launchAction('?tz_open=saved'), 'saved');
  assert.equal(launchAction('?tz_open=peer&p=-100123'), 'peer');
  assert.equal(launchPeer('?tz_open=peer&p=-100123'), -100123);
  assert.equal(launchAction('?tz_open=peer&p=abc'), 'unread');
  assert.equal(launchAction('?tz_open=javascript:alert(1)'), null);
  assert.equal(launchAction(''), null);
});

test('tebranish kuchi', () => {
  assert.equal(scaleHaptic(8, 0), 0);
  assert.equal(scaleHaptic(10, 1), 7);
  assert.equal(scaleHaptic(10, 2), 10);
  assert.equal(scaleHaptic(10, 3), 18);
  assert.deepEqual(scaleHaptic([8, 60, 12], 3), [14, 60, 22], 'pauzalar o\'zgarmaydi');
});
