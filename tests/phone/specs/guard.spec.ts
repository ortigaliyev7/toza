// APK va xavfli havolalardan himoya (guard.ts): harness/guard.html dagi soxta chatda.
import {test as base, expect, type Page, type Locator, type TestInfo} from '@playwright/test';
import {shot, expectOnScreen, isTouch} from './helpers';

const test = base.extend<{g: Page}>({
  g: async({page}, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/guard.html');
    await page.waitForFunction(() => (window as any).__tzGuard?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
const log = (p: Page) => p.evaluate(() => (window as any).__tzGuard.log as [string, string][]);
const press = (l: Locator, info: TestInfo) => (isTouch(info) ? l.tap() : l.click());
const modal = (p: Page) => p.locator('.tz-guard');
/** Oyna barmoq tekkanda chiqadi, birinchi 0.45 soniyada bosish e'tiborga olinmaydi (tasodifan yopilmasin). */
const settle = (p: Page) => p.waitForTimeout(500);

test('fishing havola bloklanadi: ochilmaydi, faqat «Tushunarli»', async({g}, info) => {
  await expect(g.locator('#l-phish')).toHaveClass(/tz-gl-block/);
  await press(g.locator('#l-phish'), info);
  await expect(modal(g)).toBeVisible();
  await expect(modal(g).locator('h3')).toHaveText('Xavfli havola bloklandi');
  await expect(modal(g)).toContainText('telegram-premium-gift.xyz');
  await expect(modal(g).locator('.tz-guard-risk'), 'ochish tugmasi yo\'q').toHaveCount(0);
  await expectOnScreen(g, modal(g), 'ogohlantirish oynasi');
  await g.waitForTimeout(300); // oyna paydo bo'lish animatsiyasi tugasin
  await shot(g, info, 'himoya-fishing');
  await settle(g);
  await press(modal(g).locator('.tz-guard-main'), info);
  await expect(modal(g)).toBeHidden();
  expect(await log(g), 'havola ochilmagan').toEqual([]);
});

test('yashirin havola («telegram.org» yozilgan, ichida soxta sayt) — tweb oynasigacha ham yetmaydi', async({g}, info) => {
  await press(g.locator('#l-hidden'), info);
  await expect(modal(g).locator('h3')).toHaveText('Xavfli havola bloklandi');
  await expect(modal(g)).toContainText('telegram.org');
  expect(await log(g)).toEqual([]);
});

test('qisqartirilgan havola: ogohlantirish, tasdiqlansa ochiladi', async({g}, info) => {
  await press(g.locator('#l-short'), info);
  await expect(modal(g)).toHaveClass(/warn/);
  const go = modal(g).locator('.tz-guard-risk');
  await expect(go, 'darrov bosib bo\'lmaydi').toBeDisabled();
  await g.waitForTimeout(300); // oyna paydo bo'lish animatsiyasi tugasin
  await shot(g, info, 'himoya-qisqa-havola');
  await expect(go).toBeEnabled({timeout: 4000});
  await press(go, info);
  await expect(modal(g)).toBeHidden();
  expect(await log(g)).toEqual([['open', 'https://bit.ly/3xYzAbC']]);
});

test('oddiy havola ogohlantirishsiz ochiladi', async({g}, info) => {
  await press(g.locator('#l-ok'), info);
  await expect(modal(g)).toHaveCount(0);
  expect(await log(g)).toEqual([['nav', 'https://kun.uz/news/2026/12/06']]);
});

test('APK: o\'zi yuklanmaydi; bosilsa «xavfli bo\'lishi mumkin» va 3 soniyadan keyin yuklanadi', async({g}, info) => {
  await g.evaluate(() => (window as any).__tzGuard.autoDownload());
  await g.waitForTimeout(300);
  await expect(modal(g), 'avto-yuklashda oyna ham chiqmaydi').toHaveCount(0);
  expect(await log(g), 'avtomatik yuklanmagan').toEqual([]);
  await expect(g.locator('#d-apk .document-size')).toBeVisible();
  const before = await g.locator('#d-apk .document-size').evaluate((el) => getComputedStyle(el, '::before').content);
  expect(before).toContain('Xavfli');

  await press(g.locator('#d-apk'), info);
  await expect(modal(g).locator('h3')).toHaveText('Bu fayl — ilova (APK)');
  await expect(modal(g)).toContainText('ishonchingiz komil bo\'lsagina o\'rnating');
  const go = modal(g).locator('.tz-guard-risk');
  await expect(go).toBeDisabled();
  await expect(go).toContainText('(3)');
  await expectOnScreen(g, modal(g), 'APK oynasi');
  await g.waitForTimeout(300); // oyna paydo bo'lish animatsiyasi tugasin
  await shot(g, info, 'himoya-apk');
  await expect(go).toBeEnabled({timeout: 5000});
  await press(go, info);
  await expect(modal(g)).toBeHidden();
  expect(await log(g)).toEqual([['download', 'Tezkor_kredit.apk']]);
});

test('APK: «Bekor qilish» — yuklanmaydi; PDF esa odatdagidek', async({g}, info) => {
  await press(g.locator('#d-apk'), info);
  await expect(modal(g)).toBeVisible();
  await settle(g);
  await press(modal(g).locator('.tz-guard-main'), info);
  await expect(modal(g)).toBeHidden();
  await press(g.locator('#d-pdf'), info);
  await expect(modal(g)).toHaveCount(0);
  expect(await log(g)).toEqual([['download', 'Shartnoma.pdf']]);
});

test('APK havola va tugmali (window.open) havola ham tekshiriladi', async({g}, info) => {
  await press(g.locator('#l-apk'), info);
  await expect(modal(g).locator('h3')).toHaveText('Havola ilova yuklab beradi');
  await settle(g);
  await press(modal(g).locator('.tz-guard-main'), info);
  await g.evaluate(() => (window as any).__tzGuard.openUrl('https://te1egram.org/login'));
  await expect(modal(g).locator('h3')).toHaveText('Xavfli havola bloklandi');
  expect(await log(g)).toEqual([]);
});

test('sozlamada o\'chirilsa — himoya ishlamaydi', async({g}, info) => {
  await g.evaluate(() => { const t = (window as any).__tzGuard; t.setFeature('fileguard', false); t.setFeature('linkguard', false); });
  await expect(g.locator('#l-phish')).not.toHaveClass(/tz-gl-block/);
  await g.evaluate(() => (window as any).__tzGuard.autoDownload());
  await press(g.locator('#l-short'), info);
  await expect(modal(g)).toHaveCount(0);
  expect((await log(g)).map((x) => x[0])).toEqual(['download', 'nav']);
});
