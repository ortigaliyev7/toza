// «Yangiliklar» lentasi (feed.ts) va pastki paneldagi tabi (mobile.ts): soxta kanallar bilan harness/feed.html da.
import {test as base, expect, type Page, type TestInfo} from '@playwright/test';
import {shot, expectOnScreen, isTouch} from './helpers';

const test = base.extend<{fd: Page}>({
  fd: async({page}, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/feed.html');
    await page.waitForFunction(() => (window as any).__tzFeed?.ready);
    await use(page);
    expect(errors, 'sahifada JS xatosi bo\'lmasligi kerak').toEqual([]);
  }
});
const log = (p: Page) => p.evaluate(() => (window as any).__tzFeed.log as [string, any?][]);

/** Telefonda — pastki paneldagi «Yangiliklar» tabi, kompyuterda (panel yo'q) — Toza sozlamalaridagi kabi to'g'ridan-to'g'ri. */
async function openFeed(p: Page, info: TestInfo) {
  if(isTouch(info)) {
    const tab = p.locator('.tz-tabbar [data-t="feed"]');
    await expect(tab).toBeVisible({timeout: 5000});
    await tab.tap();
    await expect(tab).toHaveClass(/\bon\b/);
  } else {
    await expect(p.locator('.tz-tabbar')).toBeHidden();
    await p.evaluate(() => (window as any).__tzFeed.open());
  }
  await expect(p.locator('.tz-fd')).toBeVisible();
}

test('pastki panel: 4 ta tab sig\'adi, yozuvlar kesilmaydi', async({fd}, info) => {
  test.skip(!isTouch(info), 'pastki panel faqat telefonda');
  const bar = fd.locator('.tz-tabbar');
  await expect(bar).toBeVisible({timeout: 5000});
  await expect(bar.locator('.tz-tabbar-btn')).toHaveCount(4);
  await expectOnScreen(fd, bar, 'pastki panel');
  const labels = await bar.locator('.tz-tabbar-btn > span:last-child').evaluateAll((els) => els.map((e) => ({t: e.textContent, cut: e.scrollWidth > e.clientWidth + 1})));
  expect(labels.map((l) => l.t)).toEqual(['Chatlar', 'Yangiliklar', 'Sozlamalar', 'Profil']);   // alohida Kontaktlar yo'q (egasi so'radi 2026-12-05)
  expect(labels.filter((l) => l.cut).map((l) => l.t), 'kesilgan yozuv').toEqual([]);
  for(const b of await bar.locator('.tz-tabbar-btn').all()) expect((await b.boundingBox())!.width, 'tugma barmoqqa yetarli').toBeGreaterThanOrEqual(56);
  await shot(fd, info, 'yangiliklar-panel');
});

test('Obunalar: kanallar postlari bitta lentada, yangisi tepada', async({fd}, info) => {
  await openFeed(fd, info);
  const cards = fd.locator('.tz-fd-list .tz-fd-card');
  await expect(cards.first()).toBeVisible();
  // tartib: 2 daq (Kun.uz) → 10 daq albom → 2 soat (uzun matn) → 3 soat video → kecha (musiqa) → 2 kun oldin
  await expect(cards).toHaveCount(6);
  const names = await cards.locator('.tz-fd-name').allTextContents();
  expect(names[0]).toBe('Kun.uz');
  expect(names[1]).toBe('Daryo Foto');
  expect(names).not.toContain('Eski kanal');                       // 14 kundan eski
  expect(names).not.toContain('Guruh');                            // guruh kanal emas
  await expect(cards.nth(0).locator('.tz-fd-time')).toHaveText('2 daq');
  await expect(cards.nth(0).locator('.tz-fd-dot')).toHaveCount(1); // o'qilmagan
  await expect(cards.nth(5).locator('.tz-fd-dot')).toHaveCount(0); // o'qilgan
  // albom: bitta karta, «3 ta» belgisi, matni bor
  await expect(cards.nth(1).locator('.tz-fd-badge')).toHaveText('3 ta');
  await expect(cards.nth(1).locator('.tz-fd-text')).toHaveText('Tog\'lardagi qish: 3 ta surat');
  await expect(cards.nth(1).locator('.tz-fd-media canvas')).toHaveCount(1);
  // ko'rishlar soni
  await expect(cards.nth(0).locator('.tz-fd-foot')).toHaveText('15,3 ming');
  // matnsiz musiqa — yozuv bilan
  await expect(fd.locator('.tz-fd-chip')).toHaveText('Musiqa');
  // sarlavha ekranda, karta ekrandan chiqmaydi
  await expectOnScreen(fd, fd.locator('.tz-fd-head'), 'sarlavha');
  await expectOnScreen(fd, fd.locator('.tz-fd-seg'), 'Obunalar | Siz uchun');
  const vw = fd.viewportSize()!.width;
  for(const c of await cards.all()) { const b = (await c.boundingBox())!; expect(b.x + b.width, 'karta o\'ngdan chiqmasin').toBeLessThanOrEqual(vw + .5); }
  await shot(fd, info, 'yangiliklar-obunalar');
});

test('Obunalar: uzun matn «Ko\'proq», postni bosish kanalni o\'sha joyda ochadi', async({fd}, info) => {
  await openFeed(fd, info);
  const long = fd.locator('.tz-fd-card', {hasText: 'Bugungi asosiy yangiliklar'});
  const text = long.locator('.tz-fd-text');
  const h0 = (await text.boundingBox())!.height;
  await long.locator('.tz-fd-more').click();
  await expect(long.locator('.tz-fd-more')).toHaveCount(0);
  expect((await text.boundingBox())!.height).toBeGreaterThan(h0 + 40);
  expect((await log(fd)).some(([n]) => n === 'open'), '«Ko\'proq» kanalni ochmasligi kerak').toBe(false);
  await fd.locator('.tz-fd-card', {hasText: 'Yangi telefonning video sharhi'}).locator('.tz-fd-name').click();
  await expect(fd.locator('.tz-fd')).toHaveCount(0);
  expect((await log(fd)).find(([n]) => n === 'open')?.[1]).toEqual({peerId: -103, lastMsgId: 9});
  if(isTouch(info)) await expect(fd.locator('.tz-tabbar [data-t="chats"]')).toHaveClass(/\bon\b/);
});

test('Siz uchun: tavsiya kanallar, obunachilar soni, oxirgi post va «Qo\'shilish»', async({fd}, info) => {
  await openFeed(fd, info);
  await fd.locator('.tz-fd-seg button', {hasText: 'Siz uchun'}).click();
  const cards = fd.locator('.tz-fd-list .tz-fd-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0).locator('.tz-fd-time')).toHaveText('245 ming obunachi');
  await expect(cards.nth(0).locator('.tz-fd-prev')).toContainText('Paxtakor');
  await expect(cards.nth(2).locator('.tz-fd-prev')).toContainText('Rasm');
  const join = cards.nth(1).locator('.tz-fd-join');
  await expectOnScreen(fd, join, '«Qo\'shilish» tugmasi');
  await join.click();
  await expect(join).toHaveText('A\'zosiz');
  const l = await log(fd);
  expect(l.find(([n]) => n === 'join')?.[1]).toBe(202);
  expect(l.some(([n]) => n === 'open'), '«Qo\'shilish» kanalni ochib yubormasin').toBe(false);
  await shot(fd, info, 'yangiliklar-siz-uchun');
  // tanlangan bo'lim eslab qolinadi
  expect(await fd.evaluate(() => localStorage.getItem('toza_feed_tab'))).toBe('recs');
  await cards.nth(0).click();
  expect((await log(fd)).find(([n]) => n === 'open')?.[1]).toEqual({peerId: -201});
});

test('tungi mavzu va «Chatlar» tabi lentani yopadi', async({fd}, info) => {
  await fd.evaluate(() => document.documentElement.classList.add('night'));
  await openFeed(fd, info);
  await expect(fd.locator('.tz-fd-card').first()).toBeVisible();
  await shot(fd, info, 'yangiliklar-tungi');
  if(isTouch(info)) {
    await fd.locator('.tz-tabbar [data-t="chats"]').tap();
    await expect(fd.locator('.tz-fd')).toHaveCount(0);
  } else {
    await fd.locator('.tz-fd-head [aria-label="Orqaga"]').click();
    await expect(fd.locator('.tz-fd')).toHaveCount(0);
  }
});
