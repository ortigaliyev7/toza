// Video yuklanishi: foiz ko'rinadi va video to'liq yuklanmasdan ijro boshlanadi (harness/vidload.html, overlay vidload.ts).
// Video `stream/…` manzilidan (tweb oqimi kabi) bo'lib keladi: avval ~45%, qolgani sinov ruxsat berguncha ushlab turiladi.
import {test as base, expect, type Page, type Route} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {shot, expectOnScreen} from './helpers';

const MP4 = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../harness/fixtures/sinov.mp4'));
const CUT = Math.floor(MP4.length * 0.45);

type Gate = {release(): void; requests: string[]};
const test = base.extend<{vp: Page; gate: Gate}>({
  gate: async({}, use) => { await use({release() {}, requests: []}); },
  vp: async({page, gate}, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    let open = false; const held: (() => void)[] = [];
    gate.release = () => { open = true; held.splice(0).forEach((f) => f()); };
    await page.route('**/stream/sinov.mp4', async(route: Route) => {
      const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] || '');
      const from = m ? +m[1] : 0;
      gate.requests.push(`${from}-${m?.[2] || ''}`);
      const send = (start: number, endIncl: number) => route.fulfill({status: 206, body: MP4.subarray(start, endIncl + 1), headers: {
        'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${endIncl}/${MP4.length}`}}).catch((): void => undefined);
      if(open) return send(from, MP4.length - 1);
      if(from < CUT) return send(from, CUT - 1);                // birinchi qism darrov
      held.push(() => { void send(from, MP4.length - 1); });     // qolgani — ruxsat berilgach
    });
    await page.goto('/vidload.html');
    await page.waitForFunction(() => (window as any).__tzVid?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});

test('to\'liq yuklanmagan video ijro etiladi, foiz ko\'rinadi, keyin yozuv yo\'qoladi', async({vp, gate}, info) => {
  await vp.evaluate(() => (window as any).__tzVid.play());
  // yuklangan qism ijro etiladi: vaqt oldinga yuradi, lekin hammasi yuklanmagan
  await expect.poll(() => vp.evaluate(() => document.querySelector('video')!.currentTime), {timeout: 10_000}).toBeGreaterThan(1);
  const chip = vp.locator('.tz-vl');
  await expect(chip).toHaveClass(/\bon\b/);
  await expect(chip).toHaveText(/(Yuklandi|Yuklanmoqda…) \d{1,2}%/);
  const pct = Number((await chip.textContent())!.match(/(\d+)%/)![1]);
  expect(pct, 'yuklangan qism foizi').toBeGreaterThan(5);
  expect(pct).toBeLessThan(100);
  await expectOnScreen(vp, chip, 'yuklanish yozuvi');
  // birinchi qism tugagach video kutadi: «Yuklanmoqda… N%»
  await expect(chip).toHaveText(/Yuklanmoqda… \d{1,2}%/, {timeout: 15_000});
  await shot(vp, info, 'video-yuklanmoqda');
  gate.release();
  // qolgani kelgach ijro davom etadi va yozuv yo'qoladi
  const t0 = await vp.evaluate(() => document.querySelector('video')!.currentTime);
  await expect.poll(() => vp.evaluate(() => document.querySelector('video')!.currentTime), {timeout: 10_000}).toBeGreaterThan(t0 + 0.5);
  await expect(chip).not.toHaveClass(/\bon\b/, {timeout: 10_000});
});

test('chatdagi yuklash halqasi ostida foiz va hajm', async({vp}, info) => {
  await vp.evaluate(() => (window as any).__tzVid.ring(3.1 * 1048576, 8.4 * 1048576));
  const ring = vp.locator('.preloader-container');
  await expect(ring).toHaveAttribute('data-tz-pct', '36% · 3.1 MB / 8.4 MB');
  const after = await ring.evaluate((el) => getComputedStyle(el, '::after').content);
  expect(after).toContain('36%');
  await shot(vp, info, 'video-halqa-foiz');
  await vp.evaluate(() => (window as any).__tzVid.ring(1, 0));
  await expect(ring).not.toHaveAttribute('data-tz-pct');
});
