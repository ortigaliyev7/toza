// Aloqa va qo'ng'iroq yordamchilari. Ishga tushirish: node --experimental-strip-types --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';

import {tierOf, videoCap, TierSmoother, FallbackTracker, FreezeDetector, looksSlow, packBackup, unpackBackup, backupKey, BackupError, isRuZone, relayOrigin, parseRelays, pickRoute, sharpCap, tooHeavy, usableKbps, videoTier, gather, parseBad, parseTurn, RouteWatch} from '../overlay/src/lib/toza/net-core.ts';
import {nextCamera, tozaFlipCamera} from '../overlay/src/lib/toza/call-cam.ts';

test('aloqa darajasi', () => {
  assert.equal(tierOf({kbps: 2000, loss: 0, rtt: 60}), 'good');
  assert.equal(tierOf({kbps: 500}), 'ok');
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
  // ko'tarilish: har 6 soniyada bir pog'ona
  for(let i = 0; i < 5; i++) assert.equal(s.push('good'), 'bad');
  assert.equal(s.push('good'), 'weak');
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

test('kanal bahosi faqat kanal to\'lganda hisobga olinadi', () => {
  assert.equal(usableKbps(60, false), undefined);                    // faqat ovoz: past baho «zaif» degani emas
  assert.equal(usableKbps(undefined, true), undefined);              // Firefox
  assert.equal(usableKbps(150, true), 150);                          // cheklovsiz video: haqiqiy chegara
  assert.equal(usableKbps(275, true, 280000), undefined);            // baho cheklovga yetib turibdi: kanal kengroq bo'lishi mumkin
  assert.equal(usableKbps(130, true, 280000), 130);
  assert.equal(tierOf({kbps: usableKbps(40, false), rtt: 60, loss: 0}), 'good');
});

test('uzoq server (katta rtt) video sifatini pasaytirmaydi', () => {
  assert.equal(tierOf({kbps: 2000, rtt: 300}), 'ok');
  assert.equal(videoTier({kbps: 2000, rtt: 300}), 'good');
  assert.equal(videoTier({kbps: 2000, rtt: 900}), 'weak');           // navbat to'lib ketgan
  assert.equal(videoTier({kbps: 100, rtt: 60}), 'bad');
});

test('cheklov ko\'tarilishi: barqaror aloqada sifat tepaga chiqadi, tor kanalda tebranmaydi', () => {
  // kanal: haqiqiy kenglik; brauzer bahosi yuborilayotgan hajmdan ko'p oshmaydi
  const run = (link, sec) => {
    const s = new TierSmoother();
    let cap = null; const seen = [];
    for(let i = 0; i < sec; i++) {
      const est = Math.min(link, cap ? cap.maxBitrate / 1000 : 2500);
      cap = videoCap(s.push(videoTier({kbps: usableKbps(est, true, cap?.maxBitrate), loss: 0, rtt: 80})));
      seen.push(s.tier);
    }
    return seen;
  };
  assert.equal(run(3000, 60).at(-1), 'good');
  const mid = run(400, 120).slice(30);                                // 400 kbit/s kanal: bitta darajada turadi
  assert.deepEqual([...new Set(mid)], ['ok']);
  // yomon joydan chiqqach: oxirigacha tiklanadi
  const s = new TierSmoother(); for(let i = 0; i < 5; i++) s.push('bad');
  assert.equal(s.tier, 'bad');
  for(let i = 0; i < 18; i++) s.push('good');
  assert.equal(s.tier, 'good');
});

test('suhbatdosh videosi qotsa-yu, aloqa a\'lo bo\'lsa — o\'z kameramiz o\'chmaydi', () => {
  const f = new FallbackTracker();
  for(let i = 0; i < 30; i++) assert.equal(f.push('good', true, true), null);
  const g = new FallbackTracker(); let act = null;
  for(let i = 0; i < 6; i++) act = g.push('weak', true, true);
  assert.equal(act, 'toAudio');
});

test('old/orqa kamera: keyingisini tanlash', () => {
  assert.deepEqual(nextCamera('user', 'a', ['a', 'b']), {facing: 'environment'});
  assert.deepEqual(nextCamera('environment', 'b', ['a', 'b', 'c']), {facing: 'user'});
  assert.deepEqual(nextCamera(undefined, 'a', ['a', 'b']), {facing: 'user', deviceId: 'b'});   // kompyuter: keyingi veb-kamera
  assert.deepEqual(nextCamera(undefined, 'b', ['a', 'b']), {facing: 'user', deviceId: 'a'});
  assert.equal(nextCamera(undefined, 'a', ['a']), null);
});

test('old/orqa kamera: telefon bir vaqtda bitta kamera ochsa', async() => {
  const cam = (facing) => ({stopped: false, stop() { this.stopped = true; }, label: '', getSettings: () => ({facingMode: facing, deviceId: facing})});
  // ikkinchi kamera faqat birinchisi bo'shagach ochiladi
  let t = cam('user');
  let r = await tozaFlipCamera(t, async({facing}) => { if(!t.stopped) throw new Error('NotReadableError'); return facing; });
  assert.deepEqual(r, {stream: 'environment', facing: 'environment'});
  // orqa kamera umuman ochilmaydi: oldingisi qaytadi
  t = cam('user');
  r = await tozaFlipCamera(t, async({facing}) => { if(facing === 'environment') throw new Error('yo\'q'); return facing; });
  assert.deepEqual(r, {stream: 'user', facing: 'user'});
  // muammosiz telefon: eski kamera ochiq qoladi (callInstance o'zi yopadi), uzilish bo'lmaydi
  t = cam('environment');
  r = await tozaFlipCamera(t, async({facing}) => facing);
  assert.equal(r.facing, 'user'); assert.equal(t.stopped, false);
  // hech biri ochilmasa — xato
  await assert.rejects(tozaFlipCamera(cam('user'), async() => { throw new Error('band'); }));
});

test('tez sinov: birinchi ishlagan ko\'prikdan keyin uzoq kutilmaydi', async() => {
  const after = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  const t0 = Date.now();
  assert.deepEqual(await gather([after(20, 20), after(40, 40), after(1500, -1)], 60), [20, 40, -1]);
  assert.ok(Date.now() - t0 < 700);
  assert.deepEqual(await gather([after(10, -1), after(60, 60)], 20), [-1, 60]);     // birinchisi yiqildi: ikkinchisini kutamiz
  assert.deepEqual(await gather([after(5, -1), Promise.reject(new Error('x'))], 20), [-1, -1]);
  assert.deepEqual(await gather([], 20), []);
});

test('muzlagan ulanishni sezish', () => {
  const w = new RouteWatch();
  assert.equal(w.push(0, true, true), false);
  assert.equal(w.push(1000, false, true), false);
  assert.equal(w.push(12000, false, true), false);
  assert.equal(w.push(13000, false, true), true);                    // 12 soniyadan beri ulanmayapti
  assert.equal(w.push(14000, false, true), false);                   // qayta sanaydi
  // qisqa uzilish: xato emas
  const q = new RouteWatch();
  q.push(0, true, true); q.push(1000, false, true);
  assert.equal(q.push(5000, true, true), false); assert.equal(q.push(20000, true, true), false);
  // bir daqiqada 4 marta uzildi: provayder muzlatyapti
  const d = new RouteWatch(); let broken = false;
  for(let i = 0; i < 4; i++) { d.push(i * 6000, true, true); broken = d.push(i * 6000 + 3000, false, true); }
  assert.equal(broken, true);
  // internet yo'q yoki ilova orqa fonda: hisoblanmaydi
  const off = new RouteWatch();
  for(let i = 0; i < 60; i++) assert.equal(off.push(i * 1000, false, false), false);
  assert.equal(off.push(61000, false, true), false);
});

test('ishlamay qolgan yo\'llar ro\'yxati', () => {
  assert.deepEqual(parseBad('{"":2000,"1":500,"x":"y"}', 1000), {'': 2000});
  assert.deepEqual(parseBad('buzuq', 0), {});
  assert.deepEqual(parseBad(null, 0), {});
  // to'g'ridan yo'l muzlagan (direct = -1) — O'zbekistonda ham ko'prik
  assert.equal(pickRoute({mode: 'auto', current: '', ru: false, direct: -1, relays: [{url: '1', ms: 200}]}), '1');
  assert.equal(backupKey('toza_route_bad'), false);
  assert.equal(backupKey('toza_route_turn'), false);
});

test('ko\'prikning qo\'ng\'iroq serveri (turn.json)', () => {
  const now = 1_000_000_000_000, exp = 1_000_040_000;
  const good = {urls: ['turn:r.uz:3478?transport=udp', 'turns:r.uz:5349?transport=tcp'], username: exp + ':toza', credential: 'x', exp};
  assert.deepEqual(parseTurn(JSON.stringify(good), 'r.uz', now), good);
  assert.deepEqual(parseTurn(good, 'r.uz:8443', now), good);                                  // ko'prik boshqa portda
  assert.equal(parseTurn({...good, exp: 999_999_999}, 'r.uz', now), null);                    // eskirgan
  assert.equal(parseTurn({...good, urls: ['turn:evil.com:3478']}, 'r.uz', now), null);        // begona manzil
  assert.equal(parseTurn('<html>', 'r.uz', now), null);
  assert.equal(parseTurn({urls: 5}, 'r.uz', now), null);
});
