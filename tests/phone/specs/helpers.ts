// Umumiy yordamchilar: sahifani ochish, barmoq bilan bosib turish/surish, skrinshot, ekranga sig'ishni tekshirish.
import {test as base, expect, type Page, type Locator, type TestInfo} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
// Qurilmadagi Whisper modeli o'rniga soxtasi (internetdan 80 MB yuklamaslik uchun): har doim «salom dunyo» deydi.
const FAKE_TF = `export const env = {};
export async function pipeline(task, repo, opts) {
  for(const p of [10, 55, 100]) { opts?.progress_callback?.({file: 'model.onnx', loaded: p, total: 100}); await new Promise((r) => setTimeout(r, 60)); }
  return async () => ({text: ' salom dunyo'});
}`;

export type Opts = {srMode: 'text' | 'error' | 'silent' | 'none'; modelReady: boolean};
export const test = base.extend<Opts & {tz: Page; errors: string[]}>({
  srMode: ['text', {option: true}],
  modelReady: [false, {option: true}],
  errors: async({}, use) => { await use([]); },
  tz: async({page, srMode, modelReady, errors, context}, use) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    await context.route(TF_URL, (r) => r.fulfill({status: 200, contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}, body: FAKE_TF}));
    await page.addInitScript(([mode, ready]) => {
      (window as any).__SR_MODE = mode;
      if(ready && !sessionStorage.getItem('tz-init')) { localStorage.setItem('toza_stt_ready', '["base"]'); sessionStorage.setItem('tz-init', '1'); }
    }, [srMode, modelReady] as const);
    await page.goto('/');
    await page.waitForFunction(() => (window as any).__tz?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
export {expect};

export const isTouch = (t: TestInfo) => t.project.name !== 'desktop';

/** Skrinshot: tests/phone/screens/<qurilma>/<nom>.png (va hisobotga ilova). */
export async function shot(page: Page, info: TestInfo, name: string) {
  const dir = path.join(HERE, '..', 'screens', info.project.name);
  fs.mkdirSync(dir, {recursive: true});
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({path: file});
  await info.attach(name, {path: file, contentType: 'image/png'});
}

/** Element to'liq ekranda ko'rinadi (chetidan chiqib ketmagan). */
export async function expectOnScreen(page: Page, loc: Locator, what: string) {
  const b = (await loc.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(b, `${what}: ko'rinmayapti`).toBeTruthy();
  expect(b.x, `${what}: chapdan chiqib ketgan`).toBeGreaterThanOrEqual(0);
  expect(b.y, `${what}: tepadan chiqib ketgan`).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, `${what}: o'ngdan chiqib ketgan`).toBeLessThanOrEqual(vp.width + 0.5);
  expect(b.y + b.height, `${what}: pastdan chiqib ketgan`).toBeLessThanOrEqual(vp.height + 0.5);
  return b;
}

/** Barmoq bilan bosish/surish (haqiqiy touchstart/touchmove/touchend; Playwright'ning tap'i bosib turishni bilmaydi). */
export async function finger(page: Page, loc: Locator) {
  const b = (await loc.boundingBox())!;
  const x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  let x = x0, y = y0;
  const send = (type: string, pts = [{x, y}]) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts} as any);
  await send('touchStart');
  return {
    move: async(dx: number, dy: number, steps = 6) => {
      for(let i = 1; i <= steps; i++) { x = x0 + dx * i / steps; y = y0 + dy * i / steps; await send('touchMove'); await page.waitForTimeout(16); }
    },
    up: async() => { await send('touchEnd', []); await cdp.detach(); }
  };
}

/** Yozishni boshlash: telefonda bosib turish (holdrec.ts), kompyuterda bosish. Telefonda qo'yib yuborish funksiyasini qaytaradi. */
export async function startRecording(page: Page, info: TestInfo) {
  const btn = page.locator('.btn-send');
  if(!isTouch(info)) { await btn.click(); await expect(page.locator('.chat.rec')).toBeVisible(); return null; }
  const f = await finger(page, btn);
  await expect(page.locator('.chat.rec'), 'bosib turilganda yozish boshlanishi kerak').toBeVisible();
  return f;
}

export const log = (page: Page) => page.evaluate(() => (window as any).__tz.log as [string, any?][]);
export const has = async(page: Page, name: string) => (await log(page)).some(([n]) => n === name);
