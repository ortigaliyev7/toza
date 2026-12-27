// Tozachi yadrosi: ko'rinish kodi, Event Manager (ustuvorlik, navbat, takror), mikroharakatlar, sinxronizatsiya protokoli.
// Ishga tushirish: node --experimental-strip-types --test tests/mascot.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_LOOK, EMOTIONS, EventManager, IdleDirector, Inbox, MAX_PACKET, Outbox, STATES, TOGETHER_MS, decodeLook, decodePacket, encodeLook, encodePacket,
  mergePrefs, motionLevel, nonce, reactTo, sanitizeBehavior, sanitizeLook, sanitizePrefs, transitionFor
} from '../overlay/src/lib/toza/mascot-core.ts';
import {FACE_PARTS, mascotSvg, luminance} from '../overlay/src/lib/toza/mascot-svg.ts';

test('ko\'rinish: noma\'lum qiymatlar tashlanadi, ranglar faqat #RRGGBB', () => {
  const l = sanitizeLook({body: 'red', accent: '#00ff00', shape: 'triangle', hat: 'crown', glasses: 'yes', evil: '<script>'});
  assert.equal(l.body, DEFAULT_LOOK.body);
  assert.equal(l.accent, '#00FF00');
  assert.equal(l.shape, 'drop');
  assert.equal(l.hat, 'crown');
  assert.equal(l.glasses, false);
  assert.equal('evil' in l, false);
});

test('ko\'rinish kodi: qisqa va aniq qaytadi, buzilgani rad etiladi', () => {
  const l = sanitizeLook({...DEFAULT_LOOK, body: '#2B3446', accent: '#F472B6', shape: 'tall', size: 'l', hat: 'propeller', neck: 'scarf', glasses: true, headphones: true, character: 'sleepy', eyes: 'big', extra: 'flower'});
  const c = encodeLook(l);
  assert.ok(c.length <= 32, c);
  assert.deepEqual(decodeLook(c), l);
  assert.equal(decodeLook(c.slice(1)), null);
  assert.equal(decodeLook(c.replace(/^1/, '2')), null);
  const junk = decodeLook('1' + 'z'.repeat(c.length - 1));                 // to'g'ri uzunlik, lekin noto'g'ri qiymatlar → odatiylari
  assert.deepEqual(junk, sanitizeLook(junk));
  assert.equal(junk.body, DEFAULT_LOOK.body);
  assert.equal(decodeLook(42), null);
});

test('xulq: chegaradan tashqari qiymatlar odatiyga qaytadi', () => {
  const b = sanitizeBehavior({speed: 9, side: 'up', intensity: 'max', sync: false, hiddenUntil: -5});
  assert.equal(b.speed, 1);
  assert.equal(b.side, 'left');
  assert.equal(b.intensity, 'normal');
  assert.equal(b.sync, false);
  assert.equal(b.hiddenUntil, 0);
});

test('boshqa qurilmadan: yangisi yutadi, yashirish vaqti shu qurilmada qoladi', () => {
  const local = sanitizePrefs({look: {accent: '#22C55E'}, behavior: {hiddenUntil: 999}, u: 10});
  const remote = sanitizePrefs({look: {accent: '#3B82F6'}, behavior: {hiddenUntil: 0}, u: 20});
  const m = mergePrefs(local, remote);
  assert.equal(m.look.accent, '#3B82F6');
  assert.equal(m.behavior.hiddenUntil, 999);
  assert.equal(mergePrefs(remote, local), remote);
});

test('har bir hissiyot va hodisa uchun alohida holat bor, yuzi chiziladi', () => {
  for(const e of EMOTIONS) assert.ok(STATES['emo_' + e], e);
  for(const s of ['wake', 'enter', 'typing', 'longtyping', 'send', 'waiting', 'received', 'clean', 'fix', 'search', 'move', 'backup', 'offline', 'error', 'success',
    'wave', 'heart', 'jump', 'hello', 'joy', 'surprise', 'bye', 'together']) assert.ok(STATES[s], s);
  for(const d of Object.values(STATES)) assert.ok(FACE_PARTS[d.face], d.face);
});

test('Event Manager: ustuvorlik, navbat, takrorni to\'xtatish', () => {
  const em = new EventManager();
  assert.equal(em.play('send', 0), true);
  assert.equal(em.tick(10), 'send');
  assert.equal(em.play('send', 100), false, 'cooldown ichida takror');
  assert.equal(em.play('move', 200), true, 'pastroq ustuvorlik navbatga tushadi');
  assert.equal(em.tick(300), 'send');
  assert.equal(em.play('error', 400), true, 'yuqoriroq darrov o\'ynaydi');
  assert.equal(em.tick(450), 'error');
  // xato tugagach, navbatda kutgan «move» o'ynaydi (hali eskirmagan)
  assert.equal(em.tick(400 + STATES.error.ms + 1), 'move');
  // eskirgan navbat (2,5 s dan ko'p kutgan) tashlanadi
  const em2 = new EventManager();
  em2.play('send', 0);
  em2.play('move', 100);
  assert.equal(em2.tick(3000), 'idle');
});

test('Event Manager: doimiy shartlar va ularning ustuvorligi', () => {
  const em = new EventManager();
  em.on('typing', 0, 2000);
  assert.equal(em.tick(10), 'typing');
  em.on('offline', 20);
  assert.equal(em.tick(30), 'offline');
  em.play('received', 40);
  assert.equal(em.tick(50), 'received', 'bir martalik holat shart ustidan o\'ynaydi');
  assert.equal(em.tick(40 + STATES.received.ms + 1), 'offline');
  em.off('offline');
  assert.equal(em.tick(2500), 'idle', 'yozish shartining muddati o\'tdi');
});

test('Event Manager: tezlik holat davomiyligini o\'zgartiradi', () => {
  const em = new EventManager();
  em.speed = 2;
  em.play('greet', 0);
  assert.equal(em.tick(STATES.greet.ms / 2 + 1), 'idle');
});

test('mikroharakatlar: ketma-ket takrorlanmaydi, xarakterga qarab tezligi farq qiladi', () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const d = new IdleDirector(rnd);
  const seq = Array.from({length: 60}, () => d.next('cheerful').micro);
  for(let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
  assert.ok(new Set(seq).size >= 6, 'xilma-xil');
  const avg = (c) => { let s = 0; for(let i = 0; i < 50; i++) s += d.next(c).wait; return s / 50; };
  assert.ok(avg('active') < avg('serious'));
  const b = d.blink();
  assert.ok(b.wait >= 2000 && b.wait <= 6200);
});

test('protokol: faqat ruxsat etilgan hodisalar, matn va ortiqcha maydonlar o\'tmaydi', () => {
  const s = encodePacket({k: 'wave', n: 'abc123xy'});
  const o = JSON.parse(s);
  assert.deepEqual(o.a, [], 'rasmiy ilovalar uchun bo\'sh animatsiya');
  assert.deepEqual(decodePacket(s), {k: 'wave', n: 'abc123xy'});
  assert.deepEqual(decodePacket(encodePacket({k: 'emo', n: 'abcdef12', e: 'love'})), {k: 'emo', n: 'abcdef12', e: 'love'});
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'steal', n: 'abcdef12'}})), null);
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'emo', n: 'abcdef12', e: 'evil'}})), null);
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'wave', n: 'BAD NONCE'}})), null);
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [{i: 1, t: 0}]})), null, 'oddiy emoji animatsiyasi — bizniki emas');
  assert.equal(decodePacket('x'.repeat(MAX_PACKET + 1)), null);
  assert.equal(decodePacket('{bad json'), null);
  const withText = decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'wave', n: 'abcdef12', text: 'maxfiy'}}));
  assert.deepEqual(withText, {k: 'wave', n: 'abcdef12'}, 'qo\'shimcha maydonlar tashlanadi');
  const hello = encodePacket({k: 'hello', n: 'abcdef12', l: encodeLook(DEFAULT_LOOK)});
  assert.ok(hello.length < 120, hello);
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'hello', n: 'abcdef12', l: 'zzz'}})), null);
});

test('kiruvchi: takror nonce va haddan ko\'p paketlar tashlanadi', () => {
  const ib = new Inbox();
  const p = {k: 'wave', n: 'aaaa1111'};
  assert.equal(ib.accept('5', p, 0), true);
  assert.equal(ib.accept('5', p, 10), false);
  assert.equal(ib.accept('6', p, 20), true, 'boshqa sherik — boshqa kalit');
  assert.equal(ib.accept('5', {k: 'wave', n: 'bbbb2222'}, 30), true);
  assert.equal(ib.accept('5', {k: 'wave', n: 'cccc3333'}, 40), false, 'sekundiga 3 tadan ko\'p emas');
  let ok = 0;
  for(let i = 0; i < 100; i++) if(ib.accept('5', {k: 'joy', n: 'n' + String(i).padStart(7, '0')}, 2000 + i * 400)) ok++;
  assert.ok(ok <= 40, 'daqiqasiga 40 tadan ko\'p emas');
});

test('chiquvchi: oraliq, internet yo\'q paytda kutadi, eskirgani tashlanadi, FLOOD_WAIT', () => {
  const ob = new Outbox(700, 15000);
  ob.push('5', {k: 'heart', n: 'aaaa0001'}, 0);
  ob.push('5', {k: 'heart', n: 'aaaa0002'}, 10);
  assert.equal(ob.size, 1, 'bir xil turdagisi birlashadi');
  ob.push('5', {k: 'wave', n: 'aaaa0003'}, 20);
  assert.equal(ob.take(30, false), null, 'internet yo\'q');
  assert.equal(ob.take(40, true).p.n, 'aaaa0002');
  assert.equal(ob.take(100, true), null, '700 ms oraliq');
  assert.equal(ob.take(800, true).p.k, 'wave');
  ob.push('5', {k: 'joy', n: 'aaaa0004'}, 1000);
  assert.equal(ob.take(20000, true), null, '15 s dan eskirdi');
  ob.push('5', {k: 'joy', n: 'aaaa0005'}, 30000);
  ob.flood(3, 30000);
  assert.equal(ob.take(31000, true), null);
  assert.equal(ob.take(33100, true).p.n, 'aaaa0005');
});

test('o\'zaro munosabat: javob qaytariladi, lekin javobga javob yo\'q (cheksiz aylanish bo\'lmaydi)', () => {
  const base = {myLastJoyAt: -Infinity, now: 1000, autoReply: true, helloAnswered: false, myLook: encodeLook(DEFAULT_LOOK)};
  const w = reactTo({k: 'wave', n: 'abcd1234'}, base);
  assert.equal(w.peerState, 'wave');
  assert.equal(w.myState, 'wave');
  assert.equal(w.reply.k, 'wave');
  assert.equal(w.reply.r, 1);
  const back = reactTo(w.reply, base);
  assert.equal(back.reply, null, 'javobga javob qaytmaydi');
  assert.equal(back.myState, 'joy');
  const h = reactTo({k: 'heart', n: 'abcd1234'}, base);
  assert.equal(h.myState, 'catch', 'yurakchani qabul qilib quvonadi');
  assert.equal(reactTo({k: 'wave', n: 'abcd1234'}, {...base, autoReply: false}).reply, null);
  const hello = reactTo({k: 'hello', n: 'abcd1234', l: encodeLook(DEFAULT_LOOK)}, base);
  assert.equal(hello.reply.k, 'hello');
  assert.ok(hello.reply.l, 'salomga o\'z ko\'rinishini yuboradi');
  assert.equal(reactTo({k: 'hello', n: 'abcd1234'}, {...base, helloAnswered: true}).reply, null);
  assert.equal(reactTo({k: 'emo', n: 'abcd1234', e: 'sad'}, base).peerState, 'emo_sad');
});

test('birgalikda quvonish: ikkalasi 2,5 s ichida quvonch yuborsa — sinxron «together»', () => {
  const r = reactTo({k: 'joy', n: 'abcd1234'}, {myLastJoyAt: 1000, now: 1000 + TOGETHER_MS - 1, autoReply: true, helloAnswered: false});
  assert.equal(r.myState, 'together');
  assert.equal(r.peerState, 'together');
  assert.equal(r.reply, null);
  const late = reactTo({k: 'joy', n: 'abcd1234'}, {myLastJoyAt: 1000, now: 1000 + TOGETHER_MS + 1, autoReply: true, helloAnswered: false});
  assert.equal(late.myState, 'joy');
});

test('ekranlar orasida o\'tish va harakat darajasi', () => {
  assert.deepEqual(transitionFor('chatlist', 'chat'), {state: 'enter', dir: 1});
  assert.deepEqual(transitionFor('chat', 'chatlist'), {state: 'move', dir: -1});
  assert.equal(transitionFor('chat', 'chat'), null);
  assert.equal(transitionFor('chat', 'hidden'), null);
  assert.equal(motionLevel({reduced: true, pref: 'auto', weak: false}), 'static');
  assert.equal(motionLevel({reduced: false, pref: 'reduced', weak: false}), 'static');
  assert.equal(motionLevel({reduced: false, pref: 'auto', weak: true}), 'lite');
  assert.equal(motionLevel({reduced: false, pref: 'auto', weak: false}), 'full');
});

test('SVG: bitta personaj, barcha variantlar, to\'q tanada och chiziq', () => {
  const svg = mascotSvg({...DEFAULT_LOOK, hat: 'crown', glasses: true, headphones: true, extra: 'sparkle'});
  assert.ok(svg.startsWith('<svg'));
  for(const part of ['tzc-head', 'tzc-arm-r', 'tzc-arm-l', 'tzc-blinker', 'data-e="heart"', 'data-m="grin"', 'data-p="broom"', 'tzc-glasses']) assert.ok(svg.includes(part), part);
  assert.ok(!svg.includes('undefined'));
  assert.ok(luminance('#2B3446') < 0.12 && luminance('#FFFFFF') > 0.9);
  assert.equal(nonce(() => 0.5).length, 8);
});

// ---------------------------------------------------------------- qo'shimchalar: kayfiyat, yutuqlar, Premium, bayramlar
import {ACHIEVEMENTS, EMPTY_STATS, activeMood, applyLocks, dayKey, holidayFor, holidayLook, lockOf, visitDay} from '../overlay/src/lib/toza/mascot-core.ts';

test('kunlik kayfiyat: faqat tanlangan kuni, sherikka paketda boradi', () => {
  const d = new Date(2026, 11, 5, 10);
  assert.equal(activeMood({e: 'love', day: dayKey(d)}, d), 'love');
  assert.equal(activeMood({e: 'love', day: '2026-12-04'}, d), null);
  assert.equal(activeMood({e: 'evil', day: dayKey(d)}, d), null);
  assert.deepEqual(decodePacket(encodePacket({k: 'hello', n: 'abcdef12', m: 'happy'})), {k: 'hello', n: 'abcdef12', m: 'happy'});
  assert.equal(decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'hello', n: 'abcdef12', m: 'x'}})), null);
  const r = reactTo({k: 'hello', n: 'abcd1234'}, {myLastJoyAt: 0, now: 1, autoReply: true, helloAnswered: false, myMood: 'sad'});
  assert.equal(r.reply.m, 'sad');
});

test('ketma-ket kunlar: kecha kirgan bo\'lsa oshadi, oraliq bo\'lsa 1 dan', () => {
  let s = visitDay(EMPTY_STATS, new Date(2026, 11, 1));
  s = visitDay(s, new Date(2026, 11, 2));
  s = visitDay(s, new Date(2026, 11, 2, 23));
  assert.equal(s.streak, 2);
  s = visitDay(s, new Date(2026, 11, 3));
  assert.equal(s.streak, 3);
  s = visitDay(s, new Date(2026, 11, 6));
  assert.equal(s.streak, 1);
  assert.equal(s.best, 3);
  // oy chegarasi
  assert.equal(visitDay({...EMPTY_STATS, lastDay: '2026-11-30', streak: 4}, new Date(2026, 11, 1)).streak, 5);
});

test('yutuqlar va Premium: qulflangan narsa yechiladi, ochilgani qoladi', () => {
  const look = sanitizeLook({hat: 'propeller', extra: 'flower', outfit: 'hoodie', accent: '#FACC15'});
  const none = applyLocks(look, EMPTY_STATS, false);
  assert.equal(none.hat, 'none');
  assert.equal(none.extra, 'none');
  assert.equal(none.outfit, 'none');
  assert.equal(none.accent, DEFAULT_LOOK.accent);
  const rich = applyLocks(look, {...EMPTY_STATS, sent: 150, best: 8}, true);
  assert.deepEqual([rich.hat, rich.extra, rich.outfit, rich.accent], ['propeller', 'flower', 'hoodie', '#FACC15']);
  assert.equal(lockOf({kind: 'hat', value: 'crown'}, EMPTY_STATS, false).by, 'premium');
  assert.equal(lockOf({kind: 'hat', value: 'cap'}, EMPTY_STATS, false), null);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});

test('bayramlar: Yangi yil, Navro\'z, Ramazon, hayit', () => {
  assert.equal(holidayFor(new Date(2026, 11, 31), null), 'newyear');
  assert.equal(holidayFor(new Date(2027, 0, 3), null), 'newyear');
  assert.equal(holidayFor(new Date(2027, 2, 21), null), 'navruz');
  assert.equal(holidayFor(new Date(2027, 4, 10), {month: 9, day: 5}), 'ramadan');
  assert.equal(holidayFor(new Date(2027, 4, 10), {month: 10, day: 1}), 'hayit');
  assert.equal(holidayFor(new Date(2027, 4, 10), {month: 3, day: 1}), null);
  assert.equal(holidayLook(DEFAULT_LOOK, 'newyear').hat, 'santa');
  assert.equal(holidayLook(DEFAULT_LOOK, 'navruz').hat, 'doppi');
  assert.equal(holidayLook(DEFAULT_LOOK, null), DEFAULT_LOOK);
  // yangi bosh kiyimlar kodda ham ishlaydi
  const l = sanitizeLook({hat: 'doppi', extra: 'tulips'});
  assert.deepEqual(decodeLook(encodeLook(l)), l);
});

test('ism: tozalanadi, 16 belgigacha, bo\'sh bo\'lsa Tozachi; boshqa qurilmaga ko\'chadi', async() => {
  const {sanitizeName, DEFAULT_NAME} = await import('../overlay/src/lib/toza/mascot-core.ts');
  assert.equal(sanitizeName('  Dumbul  '), 'Dumbul');
  assert.equal(sanitizeName('<b>Ali</b>'), 'bAli/b');
  assert.equal(sanitizeName(''), DEFAULT_NAME);
  assert.equal(sanitizeName(42), DEFAULT_NAME);
  assert.equal(Array.from(sanitizeName('😀'.repeat(30))).length, 16);
  assert.equal(sanitizeBehavior({name: 'Mushuk'}).name, 'Mushuk');
  assert.equal(sanitizeBehavior({}).roam, false);
  assert.equal(sanitizeBehavior({roam: true}).roam, false, 'eski saqlangan odatiy qiymat hisobga olinmaydi');
  assert.equal(sanitizeBehavior({where: 'always', roam: true}).roam, true);
});

test('mehmonga borish: paket faqat tayyor gap raqami va ism bilan; noto\'g\'ri raqam/ism rad etiladi', async() => {
  const {VISIT_LINES} = await import('../overlay/src/lib/toza/mascot-core.ts');
  const p = {k: 'visit', n: 'abcd1234', t: 2, nm: 'Dumbul', l: encodeLook(DEFAULT_LOOK)};
  const raw = encodePacket(p);
  assert.ok(raw.length <= MAX_PACKET);
  assert.deepEqual(decodePacket(raw), p);
  const bad = (o) => decodePacket(JSON.stringify({v: 1, a: [], tozachi: {k: 'visit', n: 'abcd1234', ...o}}));
  assert.equal(bad({t: VISIT_LINES.length}), null);
  assert.equal(bad({t: -1}), null);
  assert.equal(bad({t: 'salom'}), null);
  assert.equal(bad({t: 0, nm: '<script>'}), null);
  assert.equal(bad({t: 0, nm: 'x'.repeat(40)}), null);
  assert.equal(bad({t: 0, text: 'erkin matn'})?.text, undefined);
  // mehmon kelganda: avtojavob qo'l silkitish, javobga javob yo'q
  const r = reactTo(decodePacket(raw), {myLastJoyAt: -Infinity, now: 0, autoReply: true, helloAnswered: false});
  assert.equal(r.myState, 'notice');
  assert.equal(r.reply?.k, 'wave');
  assert.equal(reactTo({...p, r: 1}, {myLastJoyAt: -Infinity, now: 0, autoReply: true, helloAnswered: false}).reply, null);
});

test('o\'z rasmi: fon chetdan olib tashlanadi, ichki oq joy qoladi; faqat rasm data URL qabul qilinadi', async() => {
  const {removeBackground, opaqueBox, sanitizeImg, MAX_IMG} = await import('../overlay/src/lib/toza/mascot-core.ts');
  // 10×10 oq fon, o'rtada 4×4 ko'k kvadrat, uning ichida 1 ta oq piksel (ko'z)
  const w = 10, h = 10, px = new Uint8ClampedArray(w * h * 4).fill(255);
  const set = (x, y, r, g, b) => { const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
  for(let y = 3; y < 7; y++) for(let x = 3; x < 7; x++) set(x, y, 20, 90, 230);
  set(4, 4, 255, 255, 255);
  const cut = removeBackground(px, w, h);
  assert.ok(cut > 0.8);
  assert.equal(px[(0 * w + 0) * 4 + 3], 0);
  assert.equal(px[(4 * w + 4) * 4 + 3], 255, 'ichidagi oq piksel saqlanadi');
  assert.deepEqual(opaqueBox(px, w, h), {x: 3, y: 3, w: 4, h: 4});
  assert.equal(sanitizeImg('data:image/webp;base64,AAAA'), 'data:image/webp;base64,AAAA');
  assert.equal(sanitizeImg('data:image/svg+xml;base64,AAAA'), '');
  assert.equal(sanitizeImg('javascript:alert(1)'), '');
  assert.equal(sanitizeImg('data:image/png;base64,' + 'A'.repeat(MAX_IMG)), '');
  assert.equal(sanitizePrefs({img: 'data:image/png;base64,QUJD'}).img, 'data:image/png;base64,QUJD');
  // rasmli SVG: rasm va hissiyot belgisi bor, chizilgan yuz yo'q
  const svg = mascotSvg(DEFAULT_LOOK, 'tzc', 'data:image/png;base64,QUJD');
  assert.match(svg, /<image class="tzc-img" href="data:image\/png;base64,QUJD"/);
  assert.match(svg, /tzc-badge/);
  assert.doesNotMatch(svg, /tzc-blinker/);
});

test('yangi chizilish: har chaqiruvda gradient id takrorlanmaydi', () => {
  const a = mascotSvg(DEFAULT_LOOK), b = mascotSvg(DEFAULT_LOOK);
  const id = (s) => /radialGradient id="([^"]+)"/.exec(s)[1];
  assert.notEqual(id(a), id(b));
  assert.match(a, new RegExp(`url\\(#${id(a)}\\)`));
});

test('qachon ko\'rinsin: odatda faqat chatlar ro\'yxatida, chatda esa sherik kelganda', async() => {
  const {showsOn, calmAllows} = await import('../overlay/src/lib/toza/mascot-core.ts');
  assert.equal(sanitizeBehavior({}).where, 'calm');
  assert.equal(sanitizeBehavior({where: 'xyz'}).where, 'calm');
  for(const s of ['chat', 'search', 'profile', 'settings', 'hidden']) assert.equal(showsOn('calm', s, false), false, s);
  assert.equal(showsOn('calm', 'chatlist', false), true);
  assert.equal(showsOn('calm', 'chat', true), true);
  assert.equal(showsOn('always', 'profile', false), true);
  assert.equal(showsOn('always', 'hidden', true), false);
  assert.equal(calmAllows('backup'), false);
  assert.equal(calmAllows('tap'), true);
});

test('3D: shakldan yopiq, silliq to\'r (mesh) chiqadi; pozalar hamma harakatda chekli va joyida', async() => {
  const {ball, meshSdf, poseFor, Springs, REST, JOINTS} = await import('../overlay/src/lib/toza/mascot-3d-core.ts');
  const m = meshSdf(ball(0, 0, 0, 1), [-1.2, -1.2, -1.2], [1.2, 1.2, 1.2], 0.15);
  assert.ok(m.idx.length > 300 && m.idx.length % 3 === 0);
  for(let i = 0; i < m.pos.length; i += 3) {
    assert.ok(Math.abs(Math.hypot(m.pos[i], m.pos[i + 1], m.pos[i + 2]) - 1) < 0.06);
    assert.ok(m.pos[i] * m.nor[i] + m.pos[i + 1] * m.nor[i + 1] + m.pos[i + 2] * m.nor[i + 2] > 0.8, 'normal tashqariga');
  }
  const edges = new Map();                                       // har bir qirra aynan ikki uchburchakda: teshik yo'q
  for(let i = 0; i < m.idx.length; i += 3) for(const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const k = [m.idx[i + a], m.idx[i + b]].sort((x, y) => x - y).join();
    edges.set(k, (edges.get(k) || 0) + 1);
  }
  assert.ok([...edges.values()].every((n) => n === 2));
  for(const s of Object.keys(STATES)) for(let t = 0; t < 4; t += 0.13) {
    const p = poseFor(STATES[s].motion, t, 1.4, 1);
    for(const j of JOINTS) assert.ok(Number.isFinite(p[j]), `${s}.${j}`);
    assert.ok(Math.abs(p.y) < 1.5, s);
  }
  const sp = new Springs();
  const target = {...REST, ra: 2.5};
  for(let i = 0; i < 240; i++) sp.step(target, 1 / 60);
  assert.ok(Math.abs((sp.v?.ra ?? sp.pose?.ra ?? sp.cur?.ra) - 2.5) < 0.05);
});
