// «Tezlik va qulaylik» (qulay.ts, livebg.ts, toza-snap.html): tez ochilish nusxasi, yuborish navbati, rasmni kichraytirish,
// batareya tejash, bir qo'lda ishlatish, mavzu yaratuvchi, jonli chat foni, vidjet havolalari, tebranish kuchi.
import {test as base, expect, type Page} from '@playwright/test';
import {finger, isTouch, shot} from './helpers';

const test = base.extend<{qp: Page; errors: string[]}>({
  errors: async({}, use) => { await use([]); },
  qp: async({page, errors}, use) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/qulay.html');
    await page.waitForFunction(() => (window as any).__tz?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
const ready = (p: Page) => p.waitForFunction(() => (window as any).__tz?.ready);
const cls = (p: Page) => p.evaluate(() => document.documentElement.className);

test('tez ochilish: oxirgi chatlar JS yuklanguncha darrov ko\'rinadi, bosilgan chat keyin ochiladi', async({qp}, info) => {
  const snap = await qp.evaluate(() => (window as any).__tz.q.captureSnap());
  expect(snap.rows.length).toBe(14);
  expect(snap.rows.map((r: any) => r.n)).not.toContain('Maxfiy chat');            // yashirilgan chat nusxaga tushmaydi
  expect(snap.rows[4]).toMatchObject({n: 'Kamola', u: '5', m: 1});
  // ilova 2,5 soniyada yuklanadi deb ochamiz: nusxa darrov chiqishi kerak
  await qp.goto('/qulay.html?delay=2500');
  const box = qp.locator('#tz-snap');
  await expect(box).toBeVisible({timeout: 600});
  await expect(box.locator('.r')).toHaveCount(14);
  await expect(box.locator('.r').first()).toContainText('Aziza');
  await shot(qp, info, 'tez-ochilish');
  await box.locator('.r', {hasText: 'Jasur'}).click();
  await ready(qp);
  await expect(box).toHaveCount(0);
  await expect.poll(() => qp.evaluate(() => (window as any).__tz.opened)).toContain(103);
});

test('tez ochilish: PIN qulf yoki o\'chirilgan bo\'lsa nusxa ko\'rsatilmaydi', async({qp}) => {
  await qp.evaluate(() => (window as any).__tz.q.captureSnap());
  await qp.evaluate(() => localStorage.setItem('toza_lock', 'x'));
  await qp.goto('/qulay.html?delay=1200');
  await qp.waitForTimeout(300);
  await expect(qp.locator('#tz-snap')).toHaveCount(0);
  await ready(qp);
  await qp.evaluate(() => { localStorage.removeItem('toza_lock'); (window as any).__tz.q.setQulayPrefs({snap: false}); });
  expect(await qp.evaluate(() => localStorage.getItem('toza_snap'))).toBeNull();
});

test('sust internet: internet yo\'q paytda yuborish navbati ko\'rinadi', async({qp, context}, info) => {
  test.skip(!isTouch(info), 'ulanish paneli telefonda');
  await context.setOffline(true);
  await qp.evaluate(() => {
    const r = (window as any).__tz.rootScope;
    r.dispatchEvent('history_append', {storageKey: '1_history', message: {mid: 0.1, pFlags: {out: true, is_outgoing: true}}});
    r.dispatchEvent('history_append', {storageKey: '1_history', message: {mid: 0.2, pFlags: {out: true, is_outgoing: true}}});
  });
  const island = qp.locator('.tz-island');
  await expect(island).toContainText('navbatda 2 ta xabar', {timeout: 3000});
  await shot(qp, info, 'navbat');
  await qp.evaluate(() => (window as any).__tz.rootScope.dispatchEvent('message_sent', {storageKey: '1_history', tempId: 0.1, mid: 5}));
  await expect(island).toContainText('navbatda 1 ta xabar');
  await context.setOffline(false);
});

test('sust internet: katta rasm yuborishdan oldin kichrayadi, «Fayl» bo\'lsa tegilmaydi', async({qp}) => {
  await qp.evaluate(() => localStorage.setItem('toza_slow', '1'));
  const res = await qp.evaluate(async() => {
    const inp = document.querySelector<HTMLInputElement>('.attach-file')!;
    const got: any[] = [];
    inp.addEventListener('change', () => got.push(Array.from(inp.files || []).map((f) => ({t: f.type, s: f.size}))));
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1800;
    const x = c.getContext('2d')!, img = x.createImageData(2400, 1800);
    for(let k = 0; k < img.data.length; k += 4) { img.data[k] = (k * 7) % 255; img.data[k + 1] = (k * 13) % 251; img.data[k + 2] = Math.random() * 255; img.data[k + 3] = 255; }
    x.putImageData(img, 0, 0);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 1));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'rasm.jpg', {type: 'image/jpeg'}));
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles: true}));
    await new Promise((r) => setTimeout(r, 1500));
    return {before: blob.size, got};
  });
  expect(res.before).toBeGreaterThan(1_200_000);
  expect(res.got.length, 'tweb bitta «change» olishi kerak').toBe(1);
  expect(res.got[0][0].t).toBe('image/jpeg');
  expect(res.got[0][0].s).toBeLessThan(res.before * 0.9);
  await expect(qp.locator('.tz-ntoast')).toContainText('rasm kichraytirildi');
});

test('batareya tejash: effektlar, GIF va Tozachi to\'xtaydi, o\'chirsa sozlamalar qaytadi', async({qp}) => {
  await qp.evaluate(() => (window as any).__tz.q.setQulayPrefs({saver: {mode: 'on', at: 20}}));
  await expect.poll(() => cls(qp)).toContain('tz-saver');
  expect(await cls(qp)).toContain('tz-m-lite');
  expect(await qp.evaluate(() => (window as any).__tz.appSettings.liteMode.gif)).toBe(true);
  await qp.evaluate(() => (window as any).__tz.q.setQulayPrefs({saver: {mode: 'off'}}));
  await expect.poll(() => cls(qp)).not.toContain('tz-saver');
  expect(await qp.evaluate(() => (window as any).__tz.appSettings.liteMode.gif)).toBe(false);
  expect(await qp.evaluate(() => localStorage.getItem('toza_saver_prev'))).toBeNull();
});

test('bir qo\'lda: pastda qidiruv tugmasi, pastga surganda ekran tushadi', async({qp}, info) => {
  test.skip(!isTouch(info) || info.project.name === 'android-pc', 'faqat telefon ekranida');
  await qp.evaluate(() => (window as any).__tz.q.setQulayPrefs({onehand: {on: true, hand: 'right', reach: true}}));
  const search = qp.locator('.tz-1h-search');
  await expect(search).toBeVisible();
  const fab = await qp.locator('#new-menu').boundingBox(), sb = await search.boundingBox();
  expect(sb!.y + sb!.height).toBeLessThan(fab!.y);                                   // «yangi» tugmasi ustida
  await qp.waitForTimeout(1200);
  const f = await finger(qp, qp.locator('.tz-tabbar'));
  await f.move(0, 70, 4); await f.up();
  await expect.poll(() => cls(qp)).toContain('tz-reach');
  await qp.waitForTimeout(400);
  await shot(qp, info, 'bir-qol');
  await qp.locator('.tz-reach-back').click();
  await expect.poll(() => cls(qp)).not.toContain('tz-reach');
  await search.click();
  await expect.poll(() => qp.evaluate(() => document.activeElement?.className)).toContain('input-search-input');
  // chap qo'l: tugmalar chapga o'tadi
  await qp.evaluate(() => (window as any).__tz.q.setQulayPrefs({onehand: {hand: 'left'}}));
  await expect.poll(async() => (await qp.locator('#new-menu').boundingBox())!.x).toBeLessThan(60);
});

test('mavzu yaratuvchi: rasmdan olingan rang aksent bo\'ladi va o\'qiladigan qilinadi', async({qp}) => {
  await qp.evaluate(() => (window as any).__tz.setDsPrefs({accent: 'custom', custom: {accent: '#FFE680', tint: true}}));
  const v = await qp.evaluate(() => { const cs = getComputedStyle(document.documentElement); return {a: cs.getPropertyValue('--primary-color').trim(), bg: cs.getPropertyValue('--background-color').trim()}; });
  expect(v.a.toUpperCase()).not.toBe('#FFE680');                                     // och sariq oq fonda o'qilmaydi: to'qlashtirildi
  expect(v.a).toMatch(/^#[0-9A-F]{6}$/i);
  expect(v.bg.toUpperCase()).not.toBe('#F2F2F7');                                    // fon aksentga moyil
});

test('jonli fon: umumiy va chatga alohida, batareya tejashda to\'xtaydi', async({qp}, info) => {
  await qp.evaluate(() => (window as any).__tz.bg.setBgPrefs({def: 'aurora'}));
  const layer = qp.locator('.chat.active > .tz-livebg');
  await expect(layer).toHaveAttribute('data-bg', 'aurora');
  await expect(layer).not.toHaveClass(/paused/);
  await qp.evaluate(() => (window as any).__tz.bg.setPeerBg('101', 'stars'));
  await qp.evaluate(() => (window as any).__tzGuard.appImManager.setInnerPeer({peerId: 101}));
  await expect(layer).toHaveAttribute('data-bg', 'stars');
  await qp.waitForTimeout(500);
  await shot(qp, info, 'jonli-fon');
  await qp.evaluate(() => (window as any).__tz.q.setQulayPrefs({saver: {mode: 'on'}}));
  await expect(layer).toHaveClass(/paused/);
  await qp.evaluate(() => (window as any).__tzGuard.appImManager.setInnerPeer({peerId: 102}));
  await expect(layer).toHaveAttribute('data-bg', 'aurora');
  await qp.evaluate(() => (window as any).__tz.bg.setBgPrefs({def: 'none'}));
  await expect(layer).toHaveCount(0);
});

test('vidjet havolalari: chat, qidiruv va saqlanganlar ochiladi', async({page}) => {
  await page.goto('/qulay.html?tz_app=play&tz_open=peer&p=105');
  await ready(page);
  await expect.poll(() => page.evaluate(() => (window as any).__tz.opened)).toContain(105);
  expect(page.url()).not.toContain('tz_open');
  await page.goto('/qulay.html?tz_open=saved');
  await ready(page);
  await expect.poll(() => page.evaluate(() => (window as any).__tz.opened)).toContain(1);
  await page.goto('/qulay.html?tz_open=search');
  await ready(page);
  await expect.poll(() => page.evaluate(() => document.activeElement?.className)).toContain('input-search-input');
});

test('tebranish: kuchi tanlanadi, o\'chirishda ogohlantirish', async({qp}) => {
  await qp.evaluate(() => (window as any).__tz.setDsPrefs({haptics: true, hapLevel: 3}));
  await qp.evaluate(() => { const b = document.createElement('button'); b.className = 'popup-button danger'; b.textContent = 'O\'chirish'; document.body.append(b); b.click(); });
  expect(await qp.evaluate(() => (window as any).__tz.vib.at(-1))).toEqual([25, 80, 25]);
  await qp.waitForTimeout(60);
  await qp.evaluate(() => (window as any).__tz.setDsPrefs({hapLevel: 1}));
  await qp.waitForTimeout(60);
  await qp.evaluate(() => document.querySelector<HTMLElement>('.popup-button.danger')!.click());
  expect(await qp.evaluate(() => (window as any).__tz.vib.at(-1))).toEqual([10, 80, 10]);
});
