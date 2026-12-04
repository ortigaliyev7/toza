// Tezlik: chat ochilganda Toza arxivni qancha o'qiydi va chatni oldindan yuklash ishlaydimi.
// Natijalar: tests/phone/screens/<qurilma>/tezlik.json (PR'da «oldin/keyin» raqamlari shundan).
import {test, expect, type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const open = async(page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/speed.html');
  await page.waitForFunction(() => (window as any).__speed?.ready);
  await page.evaluate(() => (window as any).__speed.clearIdb());
  return errors;
};
const save = (project: string, name: string, data: unknown) => {
  const dir = path.join(HERE, '..', 'screens', project);
  fs.mkdirSync(dir, {recursive: true});
  const f = path.join(dir, 'tezlik.json');
  const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  all[name] = data;
  fs.writeFileSync(f, JSON.stringify(all, null, 2));
};

test.describe('chat ochilganda arxivni o\'qish', () => {
  for(const sc of [{name: 'faqat matn', texts: 5000, chats: 50, parts: 0}, {name: 'matn + 30 ta rasm', texts: 5000, chats: 50, parts: 30}]) {
    test(`${sc.name}: oldin 3 marta butun arxiv, endi faqat shu chat`, async({page}, info) => {
      test.skip(info.project.name === 'android-pc' || info.project.name === 'iphone', 'o\'lchov Android va kompyuterda yetarli');
      test.setTimeout(180_000);
      const errors = await open(page);
      await page.evaluate((s) => (window as any).__speed.seed(s), sc);
      const r = await page.evaluate(async() => {
        const s = (window as any).__speed, peer = '1007';
        const out: any = {old: [], new: []};
        for(let i = 0; i < 3; i++) {                     // navbatma-navbat, 3 marta: o'rtachasi
          out.old.push(await s.measure(() => s.oldWay(peer)));
          out.new.push(await s.measure(() => s.newWay(peer)));
        }
        out.same = JSON.stringify(await s.oldWay(peer)) === JSON.stringify(await s.newWay(peer));
        return out;
      });
      const avg = (a: {ms: number; freeze: number}[], k: 'ms' | 'freeze') => Math.round(a.reduce((x, y) => x + y[k], 0) / a.length);
      const res = {scenario: sc, oldMs: avg(r.old, 'ms'), newMs: avg(r.new, 'ms'), oldFreeze: avg(r.old, 'freeze'), newFreeze: avg(r.new, 'freeze')};
      console.log(`[${info.project.name}] ${sc.name}:`, JSON.stringify(res));
      save(info.project.name, sc.name, res);
      expect(r.same, 'natija bir xil bo\'lishi kerak').toBe(true);
      expect(res.newMs).toBeLessThan(res.oldMs);
      expect(errors).toEqual([]);
    });
  }
});

test('eski arxiv (1-versiya) yangilanadi: chat bo\'yicha o\'qish ishlaydi, fayl bo\'laklari qo\'shilmaydi', async({page}) => {
  const errors = await open(page);
  const keys = await page.evaluate(async() => {
    await new Promise<void>((res, rej) => {
      const q = indexedDB.open('toza-archive', 1);
      q.onupgradeneeded = () => { const s = q.result.createObjectStore('msgs', {keyPath: 'k'}); s.createIndex('d', 'd'); };
      q.onsuccess = () => {
        const tx = q.result.transaction('msgs', 'readwrite'), s = tx.objectStore('msgs');
        s.put({k: '5:1', peerId: '5', mid: 1, date: 1, text: 'a', u: 1, d: 0, deleted: 2});
        s.put({k: '6:1', peerId: '6', mid: 1, date: 1, text: 'b', u: 1, d: 1});
        s.put({k: 'm:5:2:0', peerId: '5', mid: 2, date: 1, text: '', u: 1, d: 0, media: {b64: 'AA=='}});
        tx.oncomplete = () => { q.result.close(); res(); }; tx.onerror = () => rej(tx.error);
      };
      q.onerror = () => rej(q.error);
    });
    const s = (window as any).__speed.store;
    const rows = await s.forPeer('5');
    return {rows: rows.map((r: any) => r.k), hasP: rows.some((r: any) => 'p' in r), dirty: (await s.dirty(10)).map((r: any) => r.k)};
  });
  expect(keys).toEqual({rows: ['5:1'], hasP: false, dirty: ['6:1']});
  expect(errors).toEqual([]);
});

test('chatni oldindan yuklash: tepadagi chatlar va sichqoncha ustidagi chat serverni kutmasdan ochiladi', async({page}, info) => {
  test.setTimeout(60_000);
  const errors = await open(page);
  const touch = info.project.name !== 'desktop';
  const RTT = 300;                                                  // soxta «server» javobi (ms)
  const tap = async(peer: number, hoverMs = 0) => {
    const li = page.locator(`.chatlist-chat[data-peer-id="${peer}"]`);
    await li.scrollIntoViewIfNeeded();
    const b = (await li.boundingBox())!;
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    const n = await page.evaluate(() => (window as any).__speed.opened.length);
    if(touch) {
      // barmoq: tegish → ~120 ms → ko'tarish (odatiy bosish)
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
      await page.waitForTimeout(120);
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    } else {
      await page.mouse.move(x, y);
      await page.waitForTimeout(hoverMs);
      await page.mouse.down(); await page.mouse.up();
    }
    await expect.poll(() => page.evaluate(() => (window as any).__speed.opened.length)).toBe(n + 1);
    return page.evaluate(() => (window as any).__speed.opened.at(-1).ms as number);
  };
  await page.evaluate((rtt) => { localStorage.setItem('toza_features', JSON.stringify({fastopen: false})); (window as any).__speed.net.rtt = rtt; (window as any).__speed.startFastOpen(); }, RTT);
  // Oldin: oldindan yuklash yo'q — bosilgan chat serverni kutadi
  const before = await tap(2, 400);
  // Keyin: ilova ochilib 2,5 s o'tgach ekrandagi tepadagi chatlar o'zi yuklanadi
  await page.evaluate(() => localStorage.setItem('toza_features', '{}'));
  await expect.poll(() => page.evaluate(() => (window as any).__speed.cache.size), {timeout: 15_000}).toBeGreaterThanOrEqual(6);
  const afterTop = await tap(3);
  const res: Record<string, number> = {rtt: RTT, before, afterTop};
  if(!touch) res.afterHover = await tap(25, 400);                // sichqoncha chat ustida turib, keyin bosildi
  console.log(`[${info.project.name}] oldindan yuklash:`, JSON.stringify(res));
  save(info.project.name, 'oldindan yuklash', res);
  expect(before).toBeGreaterThanOrEqual(RTT - 5);
  expect(afterTop).toBeLessThan(50);
  if(!touch) expect(res.afterHover).toBeLessThan(50);
  // so'rovlar ko'p emas: tepadagi 6 + oxirgi ochilganlar (2 tagacha) + bosilganlar
  const warmed = await page.evaluate(() => (window as any).__speed.net.calls.length);
  expect(warmed).toBeLessThanOrEqual(12);
  expect(errors).toEqual([]);
});
