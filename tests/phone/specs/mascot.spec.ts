// Tozachi (Toza Living Mascot System): doim tirik, ilova hodisalariga javob, ekranlar orasida o'tish, hissiyotlar,
// shaxsiylashtirish, Reduce Motion va IKKI FOYDALANUVCHI o'rtasidagi real vaqt sinxronizatsiyasi.
// Ikki foydalanuvchi — ikkita alohida brauzer konteksti (alohida localStorage, alohida Tozachi). Telegram serveri o'rniga
// sinov `messages.setTyping` so'rovini ikkinchi sahifaga `peer_typings` bo'lib yetkazadi: Toza'ning yuborish/qabul kodi haqiqiy.
import {test as base, expect, type Browser, type Page, type TestInfo} from '@playwright/test';
import {expectOnScreen, shot} from './helpers';

const test = base.extend<{tz: Page; errors: string[]}>({
  errors: async({}, use) => { await use([]); },
  tz: async({page, errors}, use) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/mascot.html?qachon=always');              // hodisalar sinovi «Doim» rejimida; «Kerak paytda» alohida sinovda
    await page.waitForFunction(() => (window as any).__tz?.ready);
    await expect(page.locator('.tzc-actor').first()).not.toHaveClass(/tzc-gone/);     // chiqib bo'lgach (yashirinligida hodisalarga javob bermaydi)
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
const snap = (p: Page) => p.evaluate(() => (window as any).__tz.snap());
const tz = (p: Page, fn: string, ...a: any[]) => p.evaluate(([f, args]) => (window as any).__tz[f as string](...(args as any[])), [fn, a] as const);
const stateIs = (p: Page, s: string | RegExp, who: 'mine' | 'peer' = 'mine') =>
  expect.poll(async() => (await snap(p))[who]?.state, {timeout: 6000, message: `${who} holati ${s}`}).toMatch(s);

test('doim tirik: uyg\'onib salomlashadi, nafas oladi, ko\'z qisadi, ekranga sig\'adi', async({page: p}, info) => {
  await p.goto('/mascot.html?qachon=always&salom=1');
  await p.waitForFunction(() => (window as any).__tz?.ready);
  await stateIs(p, 'greet');
  const actor = p.locator('.tzc-actor').first();
  await expectOnScreen(p, actor, 'Tozachi');
  // 3D personaj chizilgan va doim harakatda: ketma-ket kadrlar bir xil emas (statik rasm emas)
  const px = () => p.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('.tzc-actor .tzc-gl')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let ink = 0, sum = 0; for(let i = 0; i < d.length; i += 4) { if(d[i + 3] > 200) ink++; sum = (sum * 31 + d[i]) | 0; } return [ink / (d.length / 4), sum]; });
  await expect.poll(async() => (await px())[0], {timeout: 15_000}).toBeGreaterThan(0.1);
  await stateIs(p, 'idle');
  const a0 = (await px())[1];
  await p.waitForTimeout(600);
  expect((await px())[1]).not.toBe(a0);
  await stateIs(p, 'idle');
  await shot(p, info, 'tozachi-chatlar');
  // chatlar ro'yxatidagi qatorlar Tozachi ostida qolmaydi (pastda joy ajratilgan)
  expect(await p.evaluate(() => getComputedStyle(document.querySelector('.chatlist')!, '::after').height)).toBe('76px');
});

test('hodisalar: chat, yozish, uzun matn, yuborish, kutish, javob, o\'chirish, tahrir', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await tz(p, 'openChat', 2);
  await stateIs(p, 'enter');
  expect((await snap(p)).screen).toBe('chat');
  await tz(p, 'type', 'Salom');
  await stateIs(p, 'typing');
  await shot(p, info, 'tozachi-yozmoqda');
  await tz(p, 'type', 'Bu juda uzun xabar. '.repeat(9));
  await stateIs(p, 'longtyping');
  await tz(p, 'send');
  await stateIs(p, 'send');
  await shot(p, info, 'tozachi-yubordi');
  await stateIs(p, 'waiting');
  await tz(p, 'incoming', 2, 'Yaxshi, rahmat!');
  await stateIs(p, 'received');
  await p.waitForTimeout(1700);
  await tz(p, 'del');
  await stateIs(p, 'clean');
  await shot(p, info, 'tozachi-tozalash');
  await p.waitForTimeout(1800);
  await tz(p, 'edit');
  await stateIs(p, 'fix');
  // xabarlar Tozachi ostida qolmaydi
  expect(await p.evaluate(() => getComputedStyle(document.querySelector('.bubbles-inner')!, '::after').height)).toBe('46px');
});

test('hodisalar: internet uzilishi, xato, zaxira, qidiruv, uyqudan uyg\'onish', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await tz(p, 'offline');
  await stateIs(p, 'offline');
  await shot(p, info, 'tozachi-internet-yoq');
  await tz(p, 'online');
  await stateIs(p, 'success');
  await p.waitForTimeout(1500);
  await tz(p, 'error');
  await stateIs(p, 'error');
  await p.waitForTimeout(2100);
  await tz(p, 'backup', 'start');
  await stateIs(p, 'backup');
  await tz(p, 'backup', 'done');
  await stateIs(p, 'success');
  await p.waitForTimeout(1500);
  await tz(p, 'search', true);
  await stateIs(p, 'search');
  await tz(p, 'search', false);
  await stateIs(p, 'idle');
  // uzoq harakatsizlik → uxlaydi; ekranga tegish → uyg'onadi
  await p.evaluate(() => { const c = (window as any).__tz.m(); c.lastInput = Date.now() - 6 * 60_000; c.em.on('sleep', Date.now()); });
  await stateIs(p, 'sleep');
  await shot(p, info, 'tozachi-uxlayapti');
  await p.mouse.click(200, 200);
  await stateIs(p, 'wake');
});

test('ekranlar orasida o\'tish: chat, profil, sozlamalar, qaytish — doim ko\'rinadi, joyi o\'zgaradi', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  const where = async() => (await snap(p)).mine.rect;
  const list = await where();
  await tz(p, 'openChat', 2);
  await expect.poll(async() => (await snap(p)).screen).toBe('chat');
  await p.waitForTimeout(600);
  const inChat = await where();
  expect(Math.abs(inChat.y - list.y) + Math.abs(inChat.x - list.x)).toBeGreaterThan(4);
  // chatda yozish maydoni ustida turadi
  const ci = await p.locator('.chat-input-container').boundingBox();
  expect(inChat.y + inChat.height).toBeLessThanOrEqual(ci!.y + 10);
  expect(inChat.y + inChat.height).toBeGreaterThan(ci!.y - 20);
  await tz(p, 'profile', true);
  await expect.poll(async() => (await snap(p)).screen).toBe('profile');
  await p.waitForTimeout(600);
  await expectOnScreen(p, p.locator('.tzc-actor').first(), 'profildagi Tozachi');
  await shot(p, info, 'tozachi-profil');
  await tz(p, 'back');
  await expect.poll(async() => (await snap(p)).screen).toBe('chatlist');
  await tz(p, 'settings', true);
  await expect.poll(async() => (await snap(p)).screen).toBe('settings');
  await tz(p, 'settings', false);
  await expect.poll(async() => (await snap(p)).screen).toBe('chatlist');
  expect((await snap(p)).mine.gone).toBe(false);
});

test('hissiyotlar paneli: tegish → 11 hissiyot va birgalikdagi harakatlar, tanlangani o\'ynaydi', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await p.locator('.tzc-actor').first().click();
  const sheet = p.locator('.tzc-sheet.on');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.tzc-chip')).toHaveCount(11 + 7);
  await expect(sheet).toContainText('shaxsiy chatda');
  await p.waitForTimeout(450);                                // paydo bo'lish animatsiyasi tugasin
  await expectOnScreen(p, sheet, 'hissiyotlar paneli');
  await shot(p, info, 'tozachi-hissiyotlar');
  await sheet.locator('.tzc-chip', {hasText: 'Sevgi'}).click();
  await stateIs(p, 'emo_love');
  // foydalanuvchi tanlamaguncha kayfiyat taxmin qilinmaydi: oddiy yozish hissiyot holatini keltirmaydi
  await p.waitForTimeout(4500);
  await stateIs(p, 'idle');
});

test('shaxsiylashtirish: rang, aksessuar, xarakter — darhol ko\'rinadi va saqlanadi', async({tz: p}, info) => {
  await tz(p, 'openSettings', 'more');
  const pop = p.locator('.tz-pop');
  await expect(pop.locator('.tzc-preview .tzc')).toBeVisible();
  await pop.getByRole('radiogroup', {name: 'Bezak rangi'}).locator('.tzc-sw[data-v="#F472B6"]').click();
  await pop.locator('.tz-seg button', {hasText: 'Shlyapa'}).click();
  await pop.getByText('Ko\'zoynak').click();
  await pop.locator('.tz-seg button', {hasText: 'Faol'}).click();
  const prefs = await tz(p, 'prefs');
  expect(prefs.look).toMatchObject({accent: '#F472B6', hat: 'hat', glasses: true, character: 'active'});
  expect(await p.evaluate(() => getComputedStyle(document.querySelector('.tzc-actor .tzc')!).getPropertyValue('--tzc-accent').trim())).toBe('#F472B6');
  expect(await p.evaluate(() => (window as any).__tz.m().mine.model.input.look.glasses)).toBe(true);
  await pop.locator('.tzc-test button', {hasText: 'Yurakcha'}).click();
  await shot(p, info, 'tozachi-sozlash');
  // qayta yuklangach ham saqlangan
  await p.reload();
  await p.waitForFunction(() => (window as any).__tz?.ready);
  expect((await tz(p, 'prefs')).look.hat).toBe('hat');
  // vaqtincha yashirish
  await tz(p, 'setPrefs', {behavior: {hiddenUntil: Date.now() + 60_000}});
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(true);
  await tz(p, 'setPrefs', {behavior: {hiddenUntil: 0}});
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(false);
});

test('Reduce Motion: harakat to\'xtaydi, yuz ifodasi qoladi', async({tz: p}) => {
  await p.emulateMedia({reducedMotion: 'reduce'});
  await tz(p, 'setPrefs', {behavior: {motion: 'reduced'}});
  await expect(p.locator('.tzc-actor').first()).toHaveClass(/tzc-static/);
  await stateIs(p, 'idle');
  const pic = () => p.evaluate(() => document.querySelector<HTMLCanvasElement>('.tzc-actor .tzc-gl')!.toDataURL());
  await expect.poll(() => p.evaluate(() => (window as any).__tz.m().mine.model.cv.width), {timeout: 15_000}).not.toBe(300);
  await p.waitForTimeout(1500);
  const still = await pic();
  await p.waitForTimeout(500);
  expect(await pic()).toBe(still);
  await tz(p, 'openChat', 2);
  await tz(p, 'type', 'Salom');
  await stateIs(p, 'typing');
});

// ---------------------------------------------------------------- ikki foydalanuvchi
async function pair(browser: Browser, info: TestInfo, mode = 'always') {
  const use: any = info.project.use;
  const mk = async(me: number) => {
    const ctx = await browser.newContext({viewport: use.viewport, userAgent: use.userAgent, isMobile: use.isMobile, hasTouch: use.hasTouch, deviceScaleFactor: 1, baseURL: use.baseURL});
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    return {ctx, page, errors, me};
  };
  const A = await mk(1), B = await mk(2);
  // «Telegram serveri»: A ning so'rovi B ga, B niki A ga (kechikish 60–120 ms, haqiqiy tarmoqqa o'xshab)
  const wire = async(from: typeof A, to: typeof A) => from.page.exposeFunction('__tgSend', async(msg: any) => {
    await new Promise((r) => setTimeout(r, 60 + Math.random() * 60));
    await to.page.evaluate((m) => (window as any).__tgDeliver(m), msg).catch((): void => undefined);
  });
  await wire(A, B); await wire(B, A);
  // turli ko'rinish: B — pushti, shlyapali
  await B.page.addInitScript(() => { if(!localStorage.getItem('toza_mascot')) localStorage.setItem('toza_mascot', JSON.stringify({look: {accent: '#F472B6', hat: 'hat', body: '#FFF1E3'}, u: 1})); });
  await A.page.goto(`/mascot.html?me=1&peer=2&qachon=${mode}`);
  await B.page.goto(`/mascot.html?me=2&peer=1&qachon=${mode}`);
  for(const x of [A, B]) await x.page.waitForFunction(() => (window as any).__tz?.ready);
  return {A, B};
}

test('ikki foydalanuvchi: salomlashish, qo\'l silkitish va javob, yurakcha, birga quvonish, xayrlashish', async({browser}, info) => {
  const {A, B} = await pair(browser, info);
  const a = A.page, b = B.page;
  await stateIs(a, 'idle'); await stateIs(b, 'idle');
  // ikkalasi bir-birining chatini ochadi → «hello» almashadi, sherikning Tozachisi o'z ko'rinishida paydo bo'ladi
  await tz(a, 'openChat', 2);
  await tz(b, 'openChat', 1);
  await expect.poll(async() => (await snap(a)).peer && !(await snap(a)).peer.gone, {timeout: 8000}).toBe(true);
  await expect.poll(async() => (await snap(b)).peer && !(await snap(b)).peer.gone, {timeout: 8000}).toBe(true);
  expect(await a.evaluate(() => getComputedStyle(document.querySelector('.tzc-peer .tzc')!).getPropertyValue('--tzc-accent').trim()), 'A ekranida B ning pushti Tozachisi').toBe('#F472B6');
  expect(await a.locator('.tzc-peer .tzc-gl').count()).toBe(1);
  await a.waitForTimeout(2500);

  // 1-holat: A qo'l silkitadi → B da A ning Tozachisi silkitadi, B niki javob beradi → A da B ning Tozachisi javob silkitadi
  await a.locator('.tzc-actor').first().click();
  await expect(a.locator('.tzc-sheet.on')).toContainText('ulangan');
  await a.locator('.tzc-sheet .tzc-chip', {hasText: 'Qo\'l silkitish'}).click();
  await stateIs(a, 'wave');
  await stateIs(b, 'wave', 'peer');
  await stateIs(b, 'wave');
  await stateIs(a, 'wave', 'peer');
  await shot(a, info, 'ikki-tozachi-salom-A');
  await shot(b, info, 'ikki-tozachi-salom-B');
  await a.waitForTimeout(2200);

  // 2-holat: A yurakcha yuboradi → B Tozachisi ushlab oladi va quvonadi → A da B quvonadi (javob)
  await a.evaluate(() => (window as any).__tz.m().action('heart'));
  await stateIs(a, 'heart');
  await stateIs(b, 'heart', 'peer');
  await stateIs(b, 'catch');
  await stateIs(a, 'joy', 'peer');
  await shot(b, info, 'ikki-tozachi-yurakcha-B');
  await a.waitForTimeout(2200);

  // 3-holat: ikkalasi bir vaqtda quvonch yuboradi → ikkala ekranda «together» (sinxron)
  await Promise.all([a.evaluate(() => (window as any).__tz.m().action('joy')), b.evaluate(() => (window as any).__tz.m().action('joy'))]);
  await stateIs(a, 'together');
  await stateIs(b, 'together');
  await stateIs(a, 'together', 'peer');
  await shot(a, info, 'ikki-tozachi-birga-A');
  await a.waitForTimeout(2600);

  // hissiyot: B «hayron» yuboradi → A da B ning Tozachisi hayron
  await b.evaluate(() => (window as any).__tz.m().emotion('surprised'));
  await stateIs(a, 'emo_surprised', 'peer');

  // protokol: Telegram'ga faqat ruxsat etilgan maydonlar ketdi
  const sent = await a.evaluate(() => (window as any).__tgSent.map(([m, p]: any) => ({m, a: p.action._, data: JSON.parse(p.action.interaction.data)})));
  expect(sent.length).toBeGreaterThan(2);
  for(const s of sent) {
    expect(s.m).toBe('messages.setTyping');
    expect(s.a).toBe('sendMessageEmojiInteraction');
    expect(Object.keys(s.data).sort()).toEqual(['a', 'tozachi', 'v']);
    expect(s.data.a).toEqual([]);
    for(const k of Object.keys(s.data.tozachi)) expect(['k', 'n', 'r', 'e', 'l', 'm', 'nm', 't']).toContain(k);
  }

  // xayrlashish: B «xayr» → A da B ning Tozachisi silkitib ketadi
  await b.evaluate(() => (window as any).__tz.m().action('bye'));
  await stateIs(a, 'bye', 'peer');
  await expect.poll(async() => (await snap(a)).peer, {timeout: 6000}).toBe(null);

  expect(A.errors).toEqual([]); expect(B.errors).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('ikki foydalanuvchi: internet uzilganda kutadi, tiklanganda qayta salomlashadi; ko\'rinmas rejimda yuborilmaydi', async({browser}, info) => {
  const {A, B} = await pair(browser, info);
  const a = A.page, b = B.page;
  await tz(a, 'openChat', 2); await tz(b, 'openChat', 1);
  await expect.poll(async() => !!(await snap(a)).peer, {timeout: 8000}).toBe(true);
  await a.waitForTimeout(1500);
  // A offlayn: harakat navbatda qoladi, B ga bormaydi
  await tz(a, 'offline');
  const before = await a.evaluate(() => (window as any).__tgSent.length);
  await a.evaluate(() => (window as any).__tz.m().action('jump'));
  await a.waitForTimeout(800);
  expect(await a.evaluate(() => (window as any).__tgSent.length)).toBe(before);
  // tiklandi: navbatdagisi yuboriladi va qayta «hello»
  await tz(a, 'online');
  await stateIs(b, 'jump', 'peer');
  await expect.poll(() => a.evaluate(() => (window as any).__tgSent.map(([, p]: any) => JSON.parse(p.action.interaction.data).tozachi.k).slice(-3)), {timeout: 5000}).toContain('hello');
  // FLOOD_WAIT: Telegram «kut» desa, kutadi
  await a.evaluate(() => { (window as any).__tgFlood = 2; (window as any).__tz.m().action('wave'); });
  await a.waitForTimeout(900);
  await a.evaluate(() => (window as any).__tz.m().action('surprise'));
  const n0 = await a.evaluate(() => (window as any).__tgSent.length);
  await a.waitForTimeout(600);
  expect(await a.evaluate(() => (window as any).__tgSent.length)).toBe(n0);
  await stateIs(b, 'surprise', 'peer');
  // ko'rinmas rejim («yozmoqda» yashirish) → hech narsa yuborilmaydi, kelganlari ko'rinadi
  await a.evaluate(() => localStorage.setItem('toza_ghost_mode', JSON.stringify({noTyping: true})));
  const n1 = await a.evaluate(() => (window as any).__tgSent.length);
  await a.evaluate(() => (window as any).__tz.m().action('heart'));
  await a.waitForTimeout(900);
  expect(await a.evaluate(() => (window as any).__tgSent.length)).toBe(n1);
  await b.waitForTimeout(1500);
  await b.evaluate(() => (window as any).__tz.m().action('wave'));
  await stateIs(a, 'wave', 'peer');
  expect(A.errors).toEqual([]); expect(B.errors).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

// ---------------------------------------------------------------- qo'shimchalar
/** Gap pufakchasi ekranga to'liq sig'adi (oldin matn boshi chetda kesilib qolardi). */
const sayFits = (p: Page) => expect.poll(() => p.evaluate(() => {
  const r = document.querySelector('.tzc-say.on')?.getBoundingClientRect();
  return !!r && r.left >= 0 && r.right <= innerWidth;
}), {timeout: 3000}).toBe(true);

test('kunlik kayfiyat: tanlangan kayfiyat yuzda qoladi, belgisi ko\'rinadi', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await p.locator('.tzc-actor').first().click();
  await p.locator('.tzc-sheet .tzc-keep input').check();
  await p.locator('.tzc-sheet .tzc-chip', {hasText: /Xursand$/}).click();
  await expect(p.locator('.tzc-actor .tzc-mood')).toHaveText('😊');
  await expect(p.locator('.tzc-say.on')).toContainText('Bugungi kayfiyatim');
  await sayFits(p);
  await stateIs(p, 'idle');
  expect((await snap(p)).mine.face).toBe('happy');
  await shot(p, info, 'tozachi-kayfiyat');
});

test('tozalash yordamchisi: supuradi va nechta tozalanganini aytadi; yutuq hisoblanadi', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await p.evaluate(() => (window as any).__tz.cleanup(60));
  await stateIs(p, 'cleanup');
  await expect(p.locator('.tzc-say.on')).toContainText('Tozalayapman');
  await expect(p.locator('.tzc-say.on')).toContainText('60 ta kontakt', {timeout: 5000});
  await sayFits(p);
  await shot(p, info, 'tozachi-tozaladi');
  // 50 tadan ko'p tozalandi → «🧹» yutug'i ochiladi
  await expect(p.locator('.tzc-say.on')).toContainText('Yutuq', {timeout: 5000});
  await sayFits(p);
});

test('ovozli xabar: og\'iz ovoz balandligiga qarab ochiladi', async({tz: p}) => {
  await stateIs(p, 'idle');
  await tz(p, 'openChat', 2);
  await p.waitForTimeout(1200);
  await tz(p, 'rec', true);
  await stateIs(p, 'record');
  await expect.poll(() => p.evaluate(() => Number(getComputedStyle(document.querySelector('.tzc-actor .tzc')!).getPropertyValue('--tzc-vol')) || 0)).toBeGreaterThan(0.2);
  await tz(p, 'rec', false);
  await stateIs(p, /idle|waiting/);
});

test('yutuqlar va Premium: qulflangan aksessuar tanlanmaydi, sababi yoziladi', async({tz: p}, info) => {
  await tz(p, 'openSettings', 'more');
  const pop = p.locator('.tz-pop');
  await pop.locator('.tz-seg button', {hasText: 'Toj'}).click();
  await expect(pop).toContainText('Toza Premium');
  expect((await tz(p, 'prefs')).look.hat).toBe('none');
  await pop.locator('.tz-seg button', {hasText: 'Parrak'}).click();
  await expect(pop).toContainText('100 ta xabar');
  await expect(pop.locator('.tzc-ach')).toHaveCount(8);
  // Premium bor → toj tanlanadi
  await p.evaluate(() => localStorage.setItem('toza_biz_paid', '1'));
  await pop.locator('.tz-x').click();
  await tz(p, 'openSettings', 'more');
  await p.locator('.tz-pop .tz-seg button', {hasText: 'Toj'}).click();
  expect((await tz(p, 'prefs')).look.hat).toBe('crown');
  await shot(p, info, 'tozachi-yutuqlar');
});

test('bayram: Yangi yilda Qor bobo qalpog\'i (o\'chirsa — oddiy)', async({page: p}) => {
  await p.clock.setSystemTime(new Date(2026, 11, 31, 12));
  await p.goto('/mascot.html?salom=1');
  await p.waitForFunction(() => (window as any).__tz?.ready);
  expect(await p.evaluate(() => (window as any).__tz.m().mine.look.hat)).toBe('santa');
  await expect(p.locator('.tzc-say.on')).toContainText('Yangi yil', {timeout: 5000});
  await tz(p, 'setPrefs', {behavior: {holidays: false}});
  expect(await p.evaluate(() => (window as any).__tz.m().mine.look.hat)).toBe('none');
});

test('stikerlar: 16 ta rasm chiziladi va Telegram\'ga to\'plam bo\'lib yuboriladi', async({tz: p}, info) => {
  await tz(p, 'openSettings', 'stickers');
  const pop = p.locator('.tz-pop');
  await expect(pop.locator('.tzc-stk img')).toHaveCount(16, {timeout: 15000});
  await pop.locator('.tzc-stk img').first().scrollIntoViewIfNeeded();
  await shot(p, info, 'tozachi-stikerlar');
  await pop.getByText('stikerlar to\'plami yaratish').click();
  await expect(pop.locator('.tzc-stk a')).toContainText('t.me/addstickers/tozachi_', {timeout: 20000});
  const calls = await p.evaluate(() => (window as any).__tgSent.map(([m, x]: any) => [m, m === 'stickers.createStickerSet' ? {n: x.stickers.length, short: x.short_name, emoji: x.stickers[0].emoji, user: x.user_id._} : x.media?.mime_type]));
  expect(calls.filter((c: any) => c[0] === 'messages.uploadMedia')).toHaveLength(16);
  const create = calls.find((c: any) => c[0] === 'stickers.createStickerSet')[1];
  expect(create).toMatchObject({n: 16, emoji: '👋', user: 'inputUserSelf'});
  expect(create.short).toMatch(/^tozachi_[a-z][a-z0-9]*$/);
});

test('oddiy sozlash: tayyor Tozachi bir bosishda, ism qo\'yiladi, qolgani yashirin bo\'limda', async({tz: p}, info) => {
  await tz(p, 'openSettings');
  const pop = p.locator('.tz-pop');
  await expect(pop.locator('.tzc-preset')).toHaveCount(6);
  await expect(pop.locator('details.tzc-more')).not.toHaveAttribute('open', '');
  await expect(pop.locator('.tz-seg button', {hasText: 'Shlyapa'})).toBeHidden();
  await pop.locator('.tzc-preset', {hasText: 'Musiqachi'}).click();
  expect((await tz(p, 'prefs')).look).toMatchObject({headphones: true, accent: '#FB923C'});
  await expect(pop.locator('.tzc-preset', {hasText: 'Musiqachi'})).toHaveClass(/on/);
  await pop.getByRole('radio', {name: 'Kam', exact: true}).click();
  expect((await tz(p, 'prefs')).behavior).toMatchObject({intensity: 'low', speed: 0.8});
  await pop.locator('.tzc-name').fill('  Dumbul <3 ');
  await pop.locator('.tzc-name').press('Enter');
  await pop.locator('.tzc-name').blur();
  await expect.poll(async() => (await tz(p, 'prefs')).behavior.name).toBe('Dumbul 3');
  await expect(p.locator('.tzc-actor').first()).toHaveAttribute('aria-label', /^Dumbul 3/);
  await shot(p, info, 'tozachi-oddiy-sozlash');
  await pop.locator('details.tzc-more summary').click();
  await expect(pop.locator('.tz-seg button', {hasText: 'Shlyapa'})).toBeVisible();
});

test('o\'z rasmidan Tozachi: yuklangan rasm foni olib tashlanadi va Tozachi o\'rnida harakatlanadi', async({tz: p}, info) => {
  // sinov rasmi: oq fonda ko'k «personaj» (doira), ichida oq ko'z
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 300;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 300);
    g.fillStyle = '#1E6BFF'; g.beginPath(); g.arc(150, 160, 100, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(120, 140, 16, 0, Math.PI * 2); g.fill();
    return c.toDataURL('image/png').split(',')[1];
  });
  await tz(p, 'openSettings');
  const pop = p.locator('.tz-pop');
  await pop.locator('input[type=file]').setInputFiles({name: 'qahramon.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')});
  await expect(pop).toContainText('Tayyor!', {timeout: 8000});
  const img = (await tz(p, 'prefs')).img as string;
  expect(img).toMatch(/^data:image\/(webp|png);base64,/);
  // fon shaffof: burchak piksel alfa = 0, markaz to'liq
  const alpha = await p.evaluate(async(src) => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
    return [g.getImageData(0, 0, 1, 1).data[3], g.getImageData(im.width >> 1, im.height >> 1, 1, 1).data[3], im.width];
  }, img);
  expect(alpha[0]).toBeLessThan(20);
  expect(alpha[1]).toBe(255);
  expect(alpha[2]).toBeLessThanOrEqual(256);
  await expect(p.locator('.tzc-actor .tzc-img')).toHaveCount(1);
  await expect(p.locator('.tzc-actor .tzc-gl')).toHaveCount(0);
  await pop.locator('.tz-x').click();
  await expect(p.locator('.tzc-actor').first()).not.toHaveClass(/tzc-gone/);
  // hissiyot: rasm o'zgarmaydi, yonida belgi chiqadi; harakat (sakrash) ishlaydi
  await stateIs(p, 'idle');
  await p.evaluate(() => (window as any).__tz.m().emotion('love'));
  await expect(p.locator('.tzc-actor .tzc-badge.on text')).toHaveText('😍');
  await shot(p, info, 'tozachi-oz-rasmi');
  // qaytarish
  await tz(p, 'openSettings');
  await p.locator('.tz-pop button', {hasText: 'Chizilgan Tozachiga qaytish'}).click();
  await expect(p.locator('.tzc-actor .tzc-img')).toHaveCount(0);
  expect((await tz(p, 'prefs')).img).toBe('');
});

test('erkin sayr: bo\'sh turganda chatlar ro\'yxati bo\'ylab yurib boradi', async({tz: p}) => {
  await stateIs(p, 'idle');
  const x0 = (await snap(p)).mine.rect.x;
  await p.evaluate(() => (window as any).__tz.m().walkTo(1));
  await expect.poll(async() => (await snap(p)).mine.motion).toBe('walk');
  await expect.poll(async() => (await snap(p)).mine.rect.x, {timeout: 6000}).toBeGreaterThan(x0 + 60);
  await stateIs(p, 'idle');
  const r = (await snap(p)).mine.rect;
  await expectOnScreen(p, p.locator('.tzc-actor').first(), 'Tozachi');
  expect(r.x + r.width).toBeLessThanOrEqual(p.viewportSize()!.width);
});

test('ikki foydalanuvchi: Tozachi mehmonga boradi — A ekranidan chiqib, B telefonida gapni aytadi va qaytadi', async({browser}, info) => {
  const {A, B} = await pair(browser, info);
  const a = A.page, b = B.page;
  await a.evaluate(() => (window as any).__tz.setPrefs({behavior: {name: 'Dumbul'}}));
  await tz(a, 'openChat', 2);
  await tz(b, 'openChat', 1);
  await expect.poll(async() => (await snap(a)).peer && !(await snap(a)).peer.gone, {timeout: 8000}).toBe(true);
  await a.waitForTimeout(1500);
  await a.locator('.tzc-actor').first().click();
  await expect(a.locator('.tzc-sheet.on')).toContainText('Dumbul mehmonga borsin');
  await a.locator('.tzc-sheet .tzc-chip', {hasText: 'Seni sog\'indim'}).click();
  // A: Tozachi ekrandan chiqib ketadi
  await expect.poll(async() => (await snap(a)).mine.rect.x, {timeout: 5000}).toBeGreaterThan(a.viewportSize()!.width);
  // B: mehmon kiradi, ismi va gapi ko'rinadi, B ning Tozachisi quvonadi
  const guest = b.locator('.tzc-guest');
  await expect(guest).toHaveCount(1, {timeout: 5000});
  await expect(guest.locator('.tzc-tag')).toContainText('Dumbul');
  await expect(guest.locator('.tzc-say')).toContainText('Seni sog\'indim', {timeout: 5000});
  await expect.poll(async() => (await snap(b)).log.some((l: any) => l.k === 'visit' && l.dir === 'in')).toBe(true);
  await shot(b, info, 'mehmon-tozachi-B');
  // mehmon qaytib ketadi, A niki joyiga qaytadi
  await expect(guest).toHaveCount(0, {timeout: 9000});
  await expect.poll(async() => (await snap(a)).mine.rect.x, {timeout: 9000}).toBeLessThan(a.viewportSize()!.width);
  await expect(a.locator('.tzc-say')).toContainText('Yetkazdim', {timeout: 6000});
  for(const x of [A, B]) { expect(x.errors).toEqual([]); await x.ctx.close(); }
});

test('oson o\'chirish/yoqish: paneldan «O\'chirish», uzoq bosib yashirish, «Qaytarish» bilan darrov qaytadi', async({tz: p}, info) => {
  await stateIs(p, 'idle');
  await p.locator('.tzc-actor').first().click();
  await p.locator('.tzc-sheet.on button', {hasText: 'O\'chirish'}).click();
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(true);
  expect((await tz(p, 'prefs')).behavior.on).toBe(false);
  await expect(p.locator('.tzc-toast.on')).toContainText('o\'chirildi');
  await shot(p, info, 'tozachi-ochirildi');
  await p.locator('.tzc-toast button', {hasText: 'Qaytarish'}).click();
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(false);
  // uzoq bosish → 1 soatga yashiriladi, «Qaytarish» bilan qaytadi
  const box = (await p.locator('.tzc-actor').first().boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up();
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(true);
  await expect(p.locator('.tzc-toast.on')).toContainText('1 soatga');
  await p.locator('.tzc-toast button', {hasText: 'Qaytarish'}).click();
  await expect.poll(async() => (await snap(p)).mine.gone).toBe(false);
});

test('yangi o\'rnatishda Tozachi o\'chiq, sozlamadan yoqilsa chiqadi, tanlov saqlanadi', async({page}, info) => {
  await page.goto('/mascot.html?yangi=1');
  await page.waitForFunction(() => (window as any).__tz?.ready);
  expect(await page.evaluate(() => (window as any).__tz.prefs().behavior.on)).toBe(false);
  await expect.poll(async() => (await snap(page)).screen).toBe('hidden');
  await expect.poll(async() => (await snap(page)).mine?.gone ?? true).toBe(true);
  await shot(page, info, 'tozachi-yangi-ochiq-emas');
  await tz(page, 'setPrefs', {behavior: {on: true}});
  await expect.poll(async() => (await snap(page)).mine?.gone).toBe(false);
  await page.reload();
  await page.waitForFunction(() => (window as any).__tz?.ready);
  expect(await page.evaluate(() => (window as any).__tz.prefs().behavior.on)).toBe(true);
});

test('kerak paytda: chat, profil, sozlamalar, yangiliklar va oynalarda chiqmaydi; chatlar ro\'yxatida jim turadi', async({page: p}, info) => {
  await p.goto('/mascot.html');                                  // odatiy rejim
  await p.waitForFunction(() => (window as any).__tz?.ready);
  expect((await tz(p, 'prefs')).behavior).toMatchObject({where: 'calm', roam: false});
  const gone = async() => (await snap(p)).mine.gone;
  await expect.poll(gone).toBe(false);
  await stateIs(p, 'idle');
  await p.waitForTimeout(700);
  await shot(p, info, 'tozachi-3d-chatlar');
  const home = (await snap(p)).mine.rect;
  // boshqa chatlarga xabar kelishi va zaxira uni bezovta qilmaydi
  await p.evaluate(() => (window as any).__tz.incoming(7, 'salom'));
  await tz(p, 'backup', 'start');
  await p.waitForTimeout(900);
  expect((await snap(p)).mine.state).toBe('idle');
  await tz(p, 'backup', 'done');
  // «Yangiliklar», «Profil» sahifasi, arxiv va oynalar ustida turmaydi (ilgari turardi)
  for(const cls of ['tz-fd', 'tz-mp', 'sidebar-slider-item active', 'popup active']) {
    await p.evaluate((c) => { const e = document.createElement('div'); e.className = c; e.id = 'sinov-qatlam'; document.querySelector('#column-left')!.append(e); }, cls);
    await expect.poll(gone, {message: cls}).toBe(true);
    await p.evaluate(() => document.getElementById('sinov-qatlam')!.remove());
    await expect.poll(gone, {message: cls + ' yopilgach'}).toBe(false);
  }
  await tz(p, 'settings', true);
  await expect.poll(gone).toBe(true);
  await tz(p, 'settings', false);
  await expect.poll(gone).toBe(false);
  if(p.viewportSize()!.width <= 600) {
    await tz(p, 'openChat', 2);
    await expect.poll(gone).toBe(true);
    // chatda yozish, yuborish, javob: baribir chiqmaydi
    await tz(p, 'type', 'Salom'); await tz(p, 'send'); await tz(p, 'incoming', 2, 'Yaxshi');
    await p.waitForTimeout(700);
    expect(await gone()).toBe(true);
    // tez-tez kirib-chiqilganda miltillamaydi: chatga qaytib kirsa, orada chiqib ulgurmaydi
    await tz(p, 'back'); await p.waitForTimeout(150); await tz(p, 'openChat', 3);
    await p.waitForTimeout(600);
    expect(await gone()).toBe(true);
    await tz(p, 'back');
  }
  await expect.poll(gone).toBe(false);
  await stateIs(p, 'idle');
  // o'z joyida turibdi (ekran bo'ylab uchib kelmagan)
  const r = (await snap(p)).mine.rect;
  expect(Math.abs(r.x - home.x) + Math.abs(r.y - home.y)).toBeLessThan(3);
});

test('kerak paytda: salomlashish kuniga bir marta, qayta ochilganda jim', async({page: p}) => {
  await p.goto('/mascot.html?salom=1');
  await p.waitForFunction(() => (window as any).__tz?.ready);
  await stateIs(p, 'greet');
  await p.reload();
  await p.waitForFunction(() => (window as any).__tz?.ready);
  await p.waitForTimeout(1800);
  expect((await snap(p)).mine.state).toBe('idle');
  expect(await p.locator('.tzc-say.on').count()).toBe(0);
});

test('kerak paytda: chatda sherikning Tozachisi kelsa chiqadi; o\'chirilgan bo\'lsa sherikniki ham chiqmaydi', async({browser}, info) => {
  const {A, B} = await pair(browser, info, 'calm');
  const a = A.page, b = B.page;
  await tz(a, 'openChat', 2); await tz(b, 'openChat', 1);
  await expect.poll(async() => (await snap(a)).peer && !(await snap(a)).peer.gone && !(await snap(a)).mine.gone, {timeout: 8000}).toBe(true);
  await a.waitForTimeout(900);
  await shot(a, info, 'ikki-tozachi-3d');
  await tz(a, 'setPrefs', {behavior: {on: false}});
  await expect.poll(async() => (await snap(a)).mine.gone).toBe(true);
  await b.evaluate(() => (window as any).__tz.m().action('wave'));
  await a.waitForTimeout(700);
  expect((await snap(a)).peer?.gone ?? true).toBe(true);
  for(const x of [A, B]) { expect(x.errors).toEqual([]); await x.ctx.close(); }
});

test('WebGL yo\'q qurilmada oddiy (SVG) Tozachi ko\'rinadi', async({page: p}) => {
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; (HTMLCanvasElement.prototype as any).getContext = function(t: string, ...a: any[]) { return /webgl/.test(t) ? null : (g as any).call(this, t, ...a); }; });
  await p.goto('/mascot.html');
  await p.waitForFunction(() => (window as any).__tz?.ready);
  await expect(p.locator('.tzc-actor .tzc-svg')).toHaveCount(1);
  await expect(p.locator('.tzc-actor .tzc-gl')).toHaveCount(0);
});
