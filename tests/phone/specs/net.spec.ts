// Ulanish yo'li: Telegram ochiq / to'silgan / muzlatilgan tarmoqda Toza o'zi ko'prikni tanlaydimi (route.ts, netwatch.ts), cheklangan
// tarmoqda qo'ng'iroq serveri olinadimi (call-net.ts) va «ochiq chat» to'g'ri kuzatiladimi (peer.ts).
import {test, expect, type Page} from '@playwright/test';

type Sock = {ms: number};                                            // ms: ochilish vaqti, -1 — hech qachon ochilmaydi
type Net = {direct: Sock; self: Sock; relay?: Sock};
async function open(page: Page, net: Net, relays: string[] = []) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/toza-relays.json', (r) => r.fulfill({json: {relays}}));
  await page.addInitScript((n) => {
    const probes: string[] = JSON.parse(sessionStorage.getItem('probes') || '[]');
    (window as any).__probes = probes;
    (window as any).WebSocket = class {
      onopen?: () => void; onerror?: () => void;
      constructor(url: string) {
        const kind = url.includes('web.telegram.org') ? 'direct' : url.includes(location.host) ? 'self' : 'relay';
        probes.push(kind); sessionStorage.setItem('probes', JSON.stringify(probes));
        const ms = (n as any)[kind]?.ms ?? -1;
        if(ms >= 0) setTimeout(() => this.onopen?.(), ms);
      }
      close() { /* yopildi */ }
    };
  }, net);
  await page.goto('/net.html');
  await page.waitForFunction(() => (window as any).__net?.ready);
  return errors;
}
const route = (page: Page) => page.evaluate(() => localStorage.getItem('toza_bridge') || '').catch(() => '?');
const probes = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('probes') || '[]') as string[]);

test.describe('O\'zbekiston', () => {
  test.use({timezoneId: 'Asia/Tashkent'});

  test('Telegram ochiq: to\'g\'ridan, ko\'prikka tegilmaydi', async({page}) => {
    const errors = await open(page, {direct: {ms: 80}, self: {ms: 40}});
    await page.waitForTimeout(2000);
    expect(await route(page)).toBe('');
    expect(await probes(page)).toEqual(['direct']);
    expect(errors).toEqual([]);
  });

  test('Telegram to\'silgan: o\'zi ko\'prikka o\'tadi va xabar beradi', async({page}) => {
    await open(page, {direct: {ms: -1}, self: {ms: 60}});
    await expect.poll(() => route(page), {timeout: 9000}).toBe('1');
    await expect(page.locator('body')).toContainText('ko\'prik orqali ulandi', {timeout: 9000});
  });

  test('ulanish ochiladi, lekin muzlab qoladi: 12 soniyadan keyin ko\'prik', async({page}, info) => {
    test.skip(info.project.name === 'android-pc' || info.project.name === 'iphone', 'mantiq qurilmaga bog\'liq emas');
    await open(page, {direct: {ms: 80}, self: {ms: 60}});
    await page.waitForTimeout(3500);                                 // kuzatuvchi ishga tushdi
    expect(await route(page)).toBe('');
    const t0 = Date.now();
    await page.evaluate(() => (window as any).__net.rootScope.dispatchEvent('connection_status_change', {status: 1, dcId: 2, name: 'NET-2', isFileNetworker: false}));
    await expect.poll(() => route(page), {timeout: 25_000}).toBe('1');
    expect(Date.now() - t0).toBeGreaterThan(9000);                   // qisqa uzilishda yo'l almashmaydi
    // keyingi ochilishda ham to'g'ridan yo'lga qaytib, yana muzlab qolmaydi
    await page.waitForTimeout(3000);
    expect(await route(page)).toBe('1');
  });

  test('qo\'ng\'iroq paytida sahifa qayta yuklanmaydi', async({page}, info) => {
    test.skip(info.project.name !== 'android', 'bitta qurilma yetarli');
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.body.classList.add('is-calling')));
    await open(page, {direct: {ms: -1}, self: {ms: 60}});
    await page.waitForTimeout(6000);
    expect(await route(page)).toBe('');
  });
});

test.describe('Rossiya', () => {
  test.use({timezoneId: 'Europe/Moscow'});

  test('birinchi ochilishda darrov ko\'prik; ishlamaydigan zaxira kutib turilmaydi', async({page}) => {
    const t0 = Date.now();
    await open(page, {direct: {ms: 90}, self: {ms: 150}, relay: {ms: -1}}, ['wss://zaxira.uz']).catch(() => []);
    await expect.poll(() => route(page), {timeout: 6000}).toBe('1');
    expect(Date.now() - t0, 'oldin eng sekin javob (6 soniya) kutilardi').toBeLessThan(4500);
  });

  test('qo\'ng\'iroq uchun zaxira server logini o\'zi olinadi', async({page}) => {
    const exp = Math.floor(Date.now() / 1000) + 43200;
    await page.route('https://zaxira.uz/turn.json', (r) => r.fulfill({headers: {'access-control-allow-origin': '*'}, json: {urls: ['turn:zaxira.uz:3478?transport=udp', 'turns:zaxira.uz:5349?transport=tcp'], username: exp + ':toza', credential: 'x', exp}}));
    await page.addInitScript(() => localStorage.setItem('toza_bridge', '1'));
    await open(page, {direct: {ms: -1}, self: {ms: 40}, relay: {ms: 60}}, ['wss://zaxira.uz']);
    expect(await page.evaluate(() => (window as any).__net.tozaIceServers())).toEqual([]);
    expect(await page.evaluate(() => (window as any).__net.refreshTurn())).toBe(1);
    const ice = await page.evaluate(() => (window as any).__net.tozaIceServers());
    expect(ice).toEqual([{urls: ['turn:zaxira.uz:3478?transport=udp', 'turns:zaxira.uz:5349?transport=tcp'], username: exp + ':toza', credential: 'x'}]);
    // brauzer shu serverlar bilan ulanish ob'ektini yarata oladi
    expect(await page.evaluate((s) => { const pc = new RTCPeerConnection({iceServers: s, iceTransportPolicy: 'relay'}); pc.close(); return true; }, ice)).toBe(true);
  });
});

test('ochiq chat: qaytib kirilganda ham to\'g\'ri chat, yopilganda bo\'sh', async({page}) => {
  await open(page, {direct: {ms: 50}, self: {ms: 50}});
  await page.evaluate(() => (window as any).__net.startPeer());
  const peers = () => page.evaluate(() => (window as any).__net.peers as string[]);
  await expect.poll(peers).toEqual(['100']);                         // appImManager kechikib tayyor bo'lsa ham
  await page.evaluate(() => { const n = (window as any).__net; n.openChat(200); n.openChat(200); n.openChat(100); n.openChat(undefined); });
  expect(await peers()).toEqual(['100', '200', '100', '']);          // ilgari 100 ga qaytilganda «ochiq chat» 200 bo'lib qolardi
});
