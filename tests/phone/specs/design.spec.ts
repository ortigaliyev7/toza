// Premium dizayn va animatsiya tizimi (ds.ts, gestures.ts): ranglar, shrift, shisha, Reduce Motion, kuchsiz qurilma,
// chatni surib arxivlash, tortib yangilash, ulanish holati paneli, pastki panel indikatori, tebranish.
import {test as base, expect, type Page} from '@playwright/test';
import {finger, isTouch, shot} from './helpers';

const test = base.extend<{ds: Page; errors: string[]}>({
  errors: async({}, use) => { await use([]); },
  ds: async({page, errors}, use) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/ds.html');
    await page.waitForFunction(() => (window as any).__tz?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
const cls = (p: Page) => p.evaluate(() => document.documentElement.className);
const tz = (p: Page, fn: string, ...a: any[]) => p.evaluate(([f, args]) => (window as any).__tz[f as string](...(args as any[])), [fn, a] as const);

test('dizayn: iOS ko\'k aksent, Inter/SF shrift, shisha va prujina tokenlari', async({ds}, info) => {
  const c = await cls(ds);
  expect(c).toContain('tz-ds');
  const s = await ds.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {accent: cs.getPropertyValue('--primary-color').trim(), bg: cs.getPropertyValue('--background-color').trim(), font: getComputedStyle(document.body).fontFamily, spring: cs.getPropertyValue('--tz-spring')};
  });
  expect(s.accent.toUpperCase()).toBe('#0A84FF');
  expect(s.bg.toUpperCase()).toBe('#F2F2F7');
  expect(s.font).toContain('Toza Inter');
  expect(s.spring).toMatch(/linear\(|cubic-bezier/);
  // Inter haqiqatan yuklanadi (o'zbek lotin harflari bilan)
  const loaded = await ds.evaluate(async() => { await document.fonts.load('16px "Toza Inter"', 'Oʻzbekiston gʻalaba'); return document.fonts.check('16px "Toza Inter"', 'Oʻ'); });
  expect(loaded).toBe(true);
  await ds.waitForTimeout(1200);                              // pastki panel (1 soniyada ulanadi)
  await shot(ds, info, 'dizayn-yorug');
});

test('dizayn: tungi rejim sof qora emas, chuqur grafit', async({ds}, info) => {
  await ds.goto('/ds.html?night=1');
  await ds.waitForFunction(() => (window as any).__tz?.ready);
  const bg = await ds.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--background-color').trim());
  expect(bg.toUpperCase()).toBe('#151618');
  await ds.waitForTimeout(1200);
  await shot(ds, info, 'dizayn-tungi');
});

test('dizayn: o\'chirilsa tweb\'ning asl ko\'rinishi qaytadi', async({ds}) => {
  await tz(ds, 'setDsPrefs', {on: false});
  expect(await cls(ds)).not.toContain('tz-ds');
  expect(await tz(ds, 'theme')).toContainEqual(['setTheme']);    // asl mavzu ranglari qayta qo'yildi
});

test('harakat: Reduce Motion yoqilsa animatsiyalar o\'chadi', async({ds}) => {
  await ds.emulateMedia({reducedMotion: 'reduce'});
  await tz(ds, 'setDsPrefs', {});
  expect(await cls(ds)).toContain('tz-m-off');
  // tweb'ning o'z animatsiya darajasi 0 bo'lsa ham
  await ds.emulateMedia({reducedMotion: 'no-preference'});
  await ds.evaluate(() => document.body.className = 'animation-level-0');
  await expect.poll(() => cls(ds)).toContain('tz-m-off');
});

test('harakat: kuchsiz qurilmada shisha va og\'ir effektlar o\'chadi', async({page, errors}) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', {get: () => 2});
    Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => 4});
  });
  await page.goto('/ds.html');
  await page.waitForFunction(() => (window as any).__tz?.ready);
  const c = await cls(page);
  expect(c).toContain('tz-m-lite');
  expect(c).not.toContain('tz-glass');
  // foydalanuvchi qo'lda «To'liq» tanlasa
  await tz(page, 'setDsPrefs', {motion: 'full'});
  expect(await cls(page)).toContain('tz-m-full');
  expect(errors).toEqual([]);
});

test('pastki panel: suzuvchi indikator faol bo\'limda, tugmalar barmoqqa yetarli', async({ds}, info) => {
  test.skip(info.project.name === 'desktop', 'pastki panel faqat telefonda');
  await expect(ds.locator('.tz-tabbar')).toBeVisible({timeout: 3000});
  const r = await ds.evaluate(() => {
    const ind = document.querySelector<HTMLElement>('.tz-tabbar-ind')!, on = document.querySelector<HTMLElement>('.tz-tabbar-btn.on')!;
    const a = ind.getBoundingClientRect(), b = on.getBoundingClientRect();
    return {dx: Math.abs(a.left - b.left), dw: Math.abs(a.width - b.width), minH: Math.min(...[...document.querySelectorAll<HTMLElement>('.tz-tabbar-btn')].map((x) => x.getBoundingClientRect().height))};
  });
  expect(r.dx).toBeLessThan(2);
  expect(r.dw).toBeLessThan(2);
  expect(r.minH).toBeGreaterThanOrEqual(44);
  // alohida «Kontaktlar» bo'limi yo'q (egasi so'radi): Chatlar · Yangiliklar (#42) · Sozlamalar · Profil
  await expect(ds.locator('.tz-tabbar-btn')).toHaveText([/Chatlar$/, 'Yangiliklar', 'Sozlamalar', /Profil$/]);
});

test('chatni surish: chapga surilsa Arxiv/O\'chirish chiqadi, Arxiv bosilsa arxivlanadi', async({ds}, info) => {
  test.skip(!isTouch(info), 'sensorli ekran kerak');
  const row = ds.locator('.chatlist-chat').nth(4);
  const f = await finger(ds, row);
  await f.move(-150, 4, 8);
  await shot(ds, info, 'surish-ochiq');
  await f.up();
  await expect(row.locator('.tz-sw-acts.open')).toBeVisible();
  const arc = row.locator('.tz-sw-act.arc');
  const b = (await arc.boundingBox())!;
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(ds.viewportSize()!.width + 1);
  await arc.tap();
  await expect.poll(() => tz(ds, 'calls')).toContainEqual(['editPeerFolders', [104], 1]);
  // chat ochilib ketmadi
  expect((await tz(ds, 'calls')).some((c: any[]) => c[0] === 'open')).toBe(false);
  await expect(row).not.toHaveAttribute('style', /translate/);
});

test('chatni surish: oxirigacha surilsa darrov arxivlanadi, o\'ngga surish ishlamaydi', async({ds}, info) => {
  test.skip(!isTouch(info), 'sensorli ekran kerak');
  const vw = ds.viewportSize()!.width;
  const row = ds.locator('.chatlist-chat').nth(6);
  let f = await finger(ds, row);
  await f.move(-vw * 0.75, 0, 10);
  await expect(row.locator('.tz-sw-acts.full')).toHaveCount(1);
  await f.up();
  await expect.poll(() => tz(ds, 'calls')).toContainEqual(['editPeerFolders', [106], 1]);
  await expect(ds.locator('.tz-sw-acts')).toHaveCount(0, {timeout: 2000});
  const arcs = async() => (await tz(ds, 'calls')).filter((c: any[]) => c[0] === 'editPeerFolders').length;
  const before = await arcs();
  f = await finger(ds, ds.locator('.chatlist-chat').nth(8));
  await f.move(160, 0, 8);
  await f.up();
  await ds.waitForTimeout(300);
  expect(await arcs()).toBe(before);
  await expect(ds.locator('.tz-sw-acts')).toHaveCount(0);
});

test('chatni surish: ro\'yxat vertikal aylanadi (surish xalaqit bermaydi)', async({ds}, info) => {
  test.skip(!isTouch(info), 'sensorli ekran kerak');
  const sc = ds.locator('#folders-container .scrollable');
  await sc.evaluate((el) => { el.scrollTop = 200; });
  const f = await finger(ds, ds.locator('.chatlist-chat').nth(6));
  await f.move(-6, -160, 8);
  await f.up();
  await expect(ds.locator('.tz-sw-acts')).toHaveCount(0);
});

test('tortib yangilash: ro\'yxat tepasida pastga tortilsa yangilanadi', async({ds}, info) => {
  test.skip(!isTouch(info), 'sensorli ekran kerak');
  const f = await finger(ds, ds.locator('.chatlist-chat').nth(1));
  await f.move(0, 260, 10);
  await expect(ds.locator('.tz-ptr.ready')).toHaveCount(1);
  await shot(ds, info, 'tortib-yangilash');
  await f.up();
  await expect.poll(() => tz(ds, 'calls')).toContainEqual(['forceGetDifference']);
  await expect(ds.locator('.tz-ptr.busy')).toHaveCount(0, {timeout: 6000});
});

test('ulanish holati: uzilsa tepada «Ulanmoqda…», tiklansa «Ulandi»', async({ds}, info) => {
  test.skip(info.project.name === 'desktop', 'keng ekranda holat qidiruv maydonida ko\'rinadi (tweb)');
  await ds.evaluate(() => (window as any).__tz.rootScope.dispatchEvent('connection_status_change', {status: 1, dcId: 2, name: 'NET-2', isFileNetworker: false}));
  const pill = ds.locator('.tz-island');
  await expect(pill).toBeVisible();
  await expect(pill).not.toHaveAttribute('hidden', '');
  await expect(pill).toContainText('Ulanmoqda');
  await ds.waitForTimeout(400);
  await shot(ds, info, 'ulanish-holati');
  const box = (await pill.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  await ds.evaluate(() => (window as any).__tz.rootScope.dispatchEvent('connection_status_change', {status: 0, dcId: 2, name: 'NET-2', isFileNetworker: false}));
  await expect(pill).toContainText('Ulandi');
  await expect(pill).toHaveAttribute('hidden', '', {timeout: 3000});
});

test('yangi xabar: badge sakraydi, qator yengil yonadi', async({ds}) => {
  await ds.evaluate(() => {
    const r = (window as any).__tz.rootScope;
    r.dispatchEvent('dialog_unread', {peerId: 100, dialog: {unread_count: 1}});
    r.dispatchEvent('dialog_unread', {peerId: 100, dialog: {unread_count: 2}});
  });
  await expect(ds.locator('.chatlist-chat[data-peer-id="100"] .dialog-subtitle-badge.tz-bump')).toHaveCount(1);
  await expect(ds.locator('.chatlist-chat[data-peer-id="100"].tz-flash')).toHaveCount(1);
  // o'qilganda (son kamaysa) signal yo'q
  await ds.waitForTimeout(1100);
  await ds.evaluate(() => (window as any).__tz.rootScope.dispatchEvent('dialog_unread', {peerId: 100, dialog: {unread_count: 0}}));
  await ds.waitForTimeout(100);
  await expect(ds.locator('.chatlist-chat.tz-flash')).toHaveCount(0);
});

test('kontekst menyu: shisha va prujina bilan ochiladi; toast pastdan suzib chiqadi', async({ds}, info) => {
  await tz(ds, 'setDsPrefs', {motion: 'full', glass: 'on'});
  await tz(ds, 'openMenu');
  const m = ds.locator('.btn-menu.active');
  await expect(m).toBeVisible();
  const s = await m.evaluate((el) => { const cs = getComputedStyle(el); return {bf: cs.backdropFilter || (cs as any).webkitBackdropFilter, tf: cs.transitionTimingFunction}; });
  expect(s.bf).toContain('blur');
  expect(s.tf).toMatch(/linear|cubic-bezier/);
  await tz(ds, 'toast', 'Chat arxivlandi');
  await ds.waitForTimeout(450);
  await shot(ds, info, 'menyu-va-toast');
});

test('tebranish: kalit va surishda qisqa tebranish; o\'chirilsa yo\'q', async({ds}) => {
  await ds.evaluate(() => {
    const i = document.createElement('input'); i.type = 'checkbox'; i.id = 'cb'; document.body.append(i);
  });
  await ds.locator('#cb').dispatchEvent('change');
  expect((await ds.evaluate(() => (window as any).__tz.vib.length))).toBeGreaterThan(0);
  await tz(ds, 'setDsPrefs', {haptics: false});
  const n = await ds.evaluate(() => (window as any).__tz.vib.length);
  await ds.waitForTimeout(60);
  await ds.locator('#cb').dispatchEvent('change');
  expect(await ds.evaluate(() => (window as any).__tz.vib.length)).toBe(n);
});

// ---------------------------------------------------------------- fx.ts: o'chirish va ovozli xabar animatsiyalari
const openChat = async(p: Page) => {
  await p.evaluate(() => document.documentElement.classList.add('show-chat'));
  await p.waitForFunction(() => !!(window as any).__tz.appImManager);
  await p.waitForTimeout(1700);                               // fx.ts yuklanib, `.bubbles-remover` ni kuzata boshlasin
};
const canvasPixels = (p: Page) => p.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>('.tz-fx-canvas');
  if(!c) return 0;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let n = 0; for(let i = 3; i < d.length; i += 16) if(d[i] > 0) n++;
  return n;
});

test('o\'chirish: xabar chang bo\'lib sochiladi, keyin hech narsa qolmaydi', async({ds}, info) => {
  await openChat(ds);
  await ds.evaluate(() => (window as any).__tz.deleteBubble(3));
  await expect(ds.locator('.bubble.tz-dusting')).toHaveCount(1);
  await ds.waitForTimeout(200);
  await shot(ds, info, 'ochirish-chang');
  expect(await canvasPixels(ds)).toBeGreaterThan(20);
  await expect(ds.locator('.tz-fx-canvas')).toHaveCount(0, {timeout: 3000});   // tozalanadi
  await expect(ds.locator('.bubble[data-mid="3"]')).toHaveCount(0);
});

test('o\'chirish: Reduce Motion\'da zarracha yo\'q', async({ds}) => {
  await ds.emulateMedia({reducedMotion: 'reduce'});
  await tz(ds, 'setDsPrefs', {});
  await openChat(ds);
  await ds.evaluate(() => (window as any).__tz.deleteBubble(2));
  await ds.waitForTimeout(100);
  await expect(ds.locator('.tz-fx-canvas')).toHaveCount(0);
  await expect(ds.locator('.tz-dusting')).toHaveCount(0);
});

test('ovozli xabar: yuborilganda halqalar va kapsula uchadi, yuborish ishlaydi', async({ds}, info) => {
  await openChat(ds);
  await ds.locator('.tz-chat .btn-send').dispatchEvent('pointerdown');
  await ds.evaluate(() => (window as any).__tz.rc.handleSendButtonClick());
  await expect(ds.locator('.tz-fx-pill')).toHaveCount(1);
  await ds.waitForTimeout(160);
  await shot(ds, info, 'ovoz-yuborish');
  expect(await tz(ds, 'calls')).toContainEqual(['voice-send']);
  await expect(ds.locator('.tz-fx-pill, .tz-fx-ring')).toHaveCount(0, {timeout: 2000});
});

test('ovozli xabar: bekor qilinsa mikrofon savatga tushadi, bekor qilish ishlaydi', async({ds}, info) => {
  await openChat(ds);
  await ds.locator('.tz-chat .btn-send').dispatchEvent('pointerdown');
  await ds.evaluate(() => (window as any).__tz.rc.onCancelRecordClick());
  await expect(ds.locator('.tz-fx-bin .tz-fx-mic')).toHaveCount(1);
  await ds.waitForTimeout(300);
  await shot(ds, info, 'ovoz-bekor');
  expect(await tz(ds, 'calls')).toContainEqual(['voice-cancel']);
  await expect(ds.locator('.tz-fx-bin')).toHaveCount(0, {timeout: 2000});
  // yozilmayotganda (active=false) chaqirilsa animatsiya yo'q
  await ds.evaluate(() => (window as any).__tz.rc.onCancelRecordClick());
  await expect(ds.locator('.tz-fx-bin')).toHaveCount(0);
});

test('chatni o\'chirish: tasdiqlangach qator joyida chang', async({ds}) => {
  await ds.waitForTimeout(1700);
  await ds.locator('.chatlist-chat').nth(3).dispatchEvent('contextmenu');
  await ds.evaluate(() => { document.querySelector('.chatlist-chat[data-peer-id="103"]')!.remove(); (window as any).__tz.rootScope.dispatchEvent('dialog_drop', {peerId: 103}); });
  await ds.waitForTimeout(60);
  expect(await canvasPixels(ds)).toBeGreaterThan(20);
});
