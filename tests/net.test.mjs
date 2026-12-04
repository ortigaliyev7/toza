// Aloqa va qo'ng'iroq yordamchilari. Ishga tushirish: node --experimental-strip-types --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';

import {tierOf, videoCap, TierSmoother, FallbackTracker, FreezeDetector, looksSlow, packBackup, unpackBackup, backupKey, BackupError, isRuZone, relayOrigin, parseRelays, pickRoute, sharpCap, tooHeavy} from '../overlay/src/lib/toza/net-core.ts';

test('aloqa darajasi', () => {
  assert.equal(tierOf({kbps: 2000, loss: 0, rtt: 60}), 'good');
  assert.equal(tierOf({kbps: 700}), 'ok');
  assert.equal(tierOf({kbps: 2000, loss: 8}), 'weak');
  assert.equal(tierOf({kbps: 80}), 'bad');
  assert.equal(tierOf({rtt: 900}), 'bad');
  assert.equal(tierOf({}), 'good');                    // Firefox: o'lchov yo'q — cheklamaymiz
  assert.equal(videoCap('good'), null);
  assert.ok(videoCap('bad').maxBitrate < videoCap('weak').maxBitrate);
});

test('daraja tez pasayadi, sekin ko\'tariladi', () => {
  const s = new TierSmoother();
  s.push('bad'); s.push('bad');
  assert.equal(s.tier, 'good');
  assert.equal(s.push('bad'), 'bad');
  for(let i = 0; i < 7; i++) assert.equal(s.push('good'), 'bad');
  assert.equal(s.push('good'), 'good');
});

test('video qotsa ovozga o\'tadi, aloqa tiklansa qaytarishni taklif qiladi', () => {
  const f = new FallbackTracker();
  for(let i = 0; i < 5; i++) assert.equal(f.push('bad', false, true), null);
  assert.equal(f.push('bad', false, true), 'toAudio');
  for(let i = 0; i < 19; i++) assert.equal(f.push('good', false, false), null);
  assert.equal(f.push('good', false, false), 'backToVideo');
  // foydalanuvchi o'zi o'chirgan videoni qaytarishni taklif qilmaymiz
  const g = new FallbackTracker();
  for(let i = 0; i < 30; i++) assert.equal(g.push('good', false, false), null);
});

test('qotgan videoni aniqlash', () => {
  const d = new FreezeDetector();
  assert.equal(d.push(10, true), false);
  [10, 10, 10].forEach((n) => assert.equal(d.push(n, true), false));
  assert.equal(d.push(10, true), true);
  assert.equal(d.push(11, true), false);
  assert.equal(d.push(11, false), false);
});

test('sekin internet', () => {
  assert.equal(looksSlow({effectiveType: '2g'}), true);
  assert.equal(looksSlow({saveData: true, effectiveType: '4g'}), true);
  assert.equal(looksSlow({effectiveType: '4g', downlink: 10}), false);
  assert.equal(looksSlow(undefined), false);
});

test('sozlamalar zaxirasi: kodlar kirmaydi, parol bilan shifrlanadi', async() => {
  assert.equal(backupKey('toza_templates'), true);
  assert.equal(backupKey('toza_code'), false);
  assert.equal(backupKey('toza_biz_paid'), false);
  assert.equal(backupKey('other'), false);
  const keys = {toza_templates: '["salom"]', toza_hidden: '{"x":1}', toza_code: 'SECRET', foo: 'bar'};
  const open = await packBackup(keys);
  assert.deepEqual(Object.keys(open.keys).sort(), ['toza_hidden', 'toza_templates']);
  assert.deepEqual(await unpackBackup(JSON.stringify(open)), {toza_templates: '["salom"]', toza_hidden: '{"x":1}'});
  const enc = await packBackup(keys, 'parol1');
  const raw = JSON.stringify(enc);
  assert.ok(!raw.includes('salom'));
  await assert.rejects(unpackBackup(raw), (e) => e instanceof BackupError && e.message === 'pass');
  await assert.rejects(unpackBackup(raw, 'xato'), (e) => e instanceof BackupError && e.message === 'pass');
  assert.equal((await unpackBackup(raw, 'parol1')).toza_templates, '["salom"]');
  await assert.rejects(unpackBackup('{"a":1}'), (e) => e.message === 'format');
});

test('ko\'prik manzillari', () => {
  assert.equal(relayOrigin('Relay.Toza.uz'), 'wss://relay.toza.uz');
  assert.equal(relayOrigin('https://5-6-7-8.sslip.io/'), 'wss://5-6-7-8.sslip.io');
  assert.equal(relayOrigin('wss://r.example.com:8443'), 'wss://r.example.com:8443');
  assert.equal(relayOrigin('localhost'), '');
  assert.equal(relayOrigin('evil.com/path'), '');
  assert.equal(relayOrigin('javascript:alert(1)'), '');
  assert.equal(relayOrigin(5), '');
  assert.deepEqual(parseRelays('{"relays":["a.uz","a.uz","toza.up.railway.app","bad host"]}', 'toza.up.railway.app'), ['wss://a.uz']);
  assert.deepEqual(parseRelays('a.uz, b.uz'), ['wss://a.uz', 'wss://b.uz']);
  assert.deepEqual(parseRelays('null'), []);
  assert.equal(isRuZone('Europe/Moscow'), true);
  assert.equal(isRuZone('Asia/Tashkent'), false);
});

test('avtomatik yo\'l tanlash', () => {
  const R = (a, b = -1) => [{url: '1', ms: a}, {url: 'wss://r.uz', ms: b}];
  // Telegram ochiq (O'zbekiston): to'g'ridan
  assert.equal(pickRoute({mode: 'auto', current: '', ru: false, direct: 120, relays: R(200, 300)}), '');
  // ko'prikda edi, endi Telegram ochiq: to'g'ridanga qaytadi
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: false, direct: 120, relays: R(200)}), '');
  // to'g'ridan ochilmaydi: eng tez ko'prik
  assert.equal(pickRoute({mode: 'auto', current: '', ru: false, direct: -1, relays: R(400, 150)}), 'wss://r.uz');
  // Rossiya: to'g'ridan ochilsa ham ko'prik (sekinlashtirish)
  assert.equal(pickRoute({mode: 'auto', current: '', ru: true, direct: 90, relays: R(200)}), '1');
  // Rossiya, hech bir ko'prik ishlamaydi: to'g'ridan
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: true, direct: 90, relays: R(-1)}), '');
  // hech narsa ishlamaydi (internet yo'q): o'zgartirmaymiz
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: true, direct: -1, relays: R(-1)}), '1');
  // ishlayotgan ko'prik biroz sekinroq bo'lsa ham qoladi (behuda qayta yuklanmaydi)
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: true, direct: -1, relays: R(300, 200)}), '1');
  // ...juda sekin bo'lsa almashadi
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: true, direct: -1, relays: R(3000, 200)}), 'wss://r.uz');
  // ish o'rtasida: hozirgisi ishlasa tegmaymiz
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: false, direct: 100, relays: R(300), onlyIfBroken: true}), '1');
  assert.equal(pickRoute({mode: 'auto', current: '1', ru: false, direct: 100, relays: R(-1), onlyIfBroken: true}), '');
  // to'g'ridan juda sekin, ko'prik tez: ko'prik
  assert.equal(pickRoute({mode: 'auto', current: '', ru: false, direct: 4000, relays: R(300)}), '1');
  // qo'lda: doim ko'prik / o'chiq
  assert.equal(pickRoute({mode: 'bridge', current: '', ru: false, direct: 100, relays: R(300)}), '1');
  assert.equal(pickRoute({mode: 'bridge', current: '', ru: false, direct: 100, relays: R(300), onlyIfBroken: true}), '1');
  assert.equal(pickRoute({mode: 'direct', current: '1', ru: true, direct: -1, relays: R(300)}), '');
});

test('ko\'prik tanlovi zaxira fayliga kirmaydi', () => {
  assert.equal(backupKey('toza_bridge'), false);
  assert.equal(backupKey('toza_relays'), false);
  assert.equal(backupKey('toza_net_mode'), true);
});

test('Toza rejimi: tiniq video', () => {
  assert.equal(sharpCap('good').scaleResolutionDownBy, 1);
  assert.equal(sharpCap('weak').scaleResolutionDownBy, 1);           // zaif aloqada ham o'lcham saqlanadi
  assert.ok(sharpCap('weak').maxFramerate < sharpCap('good').maxFramerate);
  assert.ok(sharpCap('good').maxBitrate > videoCap('ok').maxBitrate);
  assert.equal(tooHeavy(Array(60).fill(16)), false);
  assert.equal(tooHeavy(Array(60).fill(70)), true);
  assert.equal(tooHeavy(Array(10).fill(70)), false);                // o'lchov yetarli emas
});
