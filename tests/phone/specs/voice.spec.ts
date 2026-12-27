// Ovozli xabar yozish, yozish paytidagi matn paneli, to'lqin animatsiyasi, diktovka, kelgan ovozni matnga aylantirish.
import {test, expect, isTouch, shot, expectOnScreen, startRecording, finger, log, has} from './helpers';

test('telefon to\'g\'ri taniladi (Kompyuter versiyasida ham)', async({tz}, info) => {
  const live = await tz.evaluate(() => (window as any).__tz.liveAvailable());
  // telefonda yozish paytidagi matn o'chirilgan (#40): brauzer tanishi mikrofonni band qiladi, qurilmadagi model esa sekin va noto'g'ri
  expect(live, `${info.project.name}: telefon deb tanilishi ${isTouch(info) ? 'kerak' : 'kerak emas'}`).toBe(!isTouch(info));
});

test('telefonda yozish: to\'lqin bor, matn paneli yo\'q, mikrofon ikkinchi marta olinmaydi', async({tz}, info) => {
  test.skip(!isTouch(info), 'faqat telefon');
  const f = await startRecording(tz, info);
  await expect(tz.locator('.tz-recblob'), 'mikrofon atrofidagi to\'lqin').toBeAttached();
  await tz.waitForTimeout(800);
  await expect(tz.locator('.tz-dict-rec')).toHaveCount(0);
  expect(await tz.evaluate(() => (window as any).__sr.starts), 'brauzer tanishi ishga tushmasligi kerak (mikrofonni band qiladi)').toBe(0);
  await shot(tz, info, 'yozish-telefon');
  if(f) await f.up(); else await tz.locator('.btn-send').click();
  await expect.poll(() => has(tz, 'voice-sent'), 'qo\'yib yuborilganda ovozli xabar ketishi kerak').toBe(true);
  await expect(tz.locator('.tz-recblob')).toHaveCount(0);
});

test('yozish: matn paneli va to\'lqin ekranda', async({tz}, info) => {
  test.skip(isTouch(info), 'telefonda yozish paytidagi matn yo\'q');
  const f = await startRecording(tz, info);
  const panel = tz.locator('.tz-dict-rec');
  await expect(panel).toBeVisible();
  await expect(tz.locator('.tz-recblob'), 'mikrofon atrofidagi to\'lqin').toBeAttached();
  await tz.waitForTimeout(400);                                    // panelning ochilish animatsiyasi tugasin
  const pb = await expectOnScreen(tz, panel, 'matn paneli');
  const ib = (await tz.locator('.chat-input-container').boundingBox())!;
  expect(pb.y + pb.height, 'panel yozish maydonining ustida turishi kerak').toBeLessThanOrEqual(ib.y + 1);
  for(const c of await tz.locator('.tz-dict-rec .tz-dchip').all()) {
    const b = (await c.boundingBox())!;
    expect(b.height, 'tugma barmoq bilan bosishga yetarli (≥ 40px)').toBeGreaterThanOrEqual(40);
  }
  // to'lqin ovoz balandligiga qarab o'zgaradi (soxta mikrofon ovoz beradi)
  await expect.poll(() => tz.evaluate(() => Number(getComputedStyle(document.querySelector('.tz-recblob')!).getPropertyValue('--tz-lv')) || 0)).toBeGreaterThan(0);

  await expect(tz.locator('.tz-dcard')).toContainText('Salom dunyo');
  await shot(tz, info, 'yozish-panel');

  if(f) await f.up(); else await tz.locator('.btn-send').click();
  await expect.poll(() => has(tz, 'voice-sent'), 'qo\'yib yuborilganda ovozli xabar ketishi kerak').toBe(true);
  await expect(panel).toHaveCount(0);
  await expect(tz.locator('.tz-recblob')).toHaveCount(0);
});

test('yozish: «Yuborish» ovoz o\'rniga matn yuboradi', async({tz}, info) => {
  test.skip(isTouch(info), 'telefonda yozish paytidagi matn yo\'q');
  await startRecording(tz, info);
  await expect(tz.locator('.tz-dcard')).toContainText('Salom dunyo', {timeout: 15_000});
  await shot(tz, info, 'yozish-matn');
  await tz.locator('.tz-dchip-main', {hasText: 'Yuborish'}).click();
  await expect(tz.locator('.bubble.out').last()).toHaveText('Salom dunyo');
  expect(await has(tz, 'voice-sent'), 'ovozli xabar ketmasligi kerak').toBe(false);
});

test.describe('kompyuter: brauzer tanishi ishlamasa', () => {
  test.use({srMode: 'error'});
  test('qurilmadagi modelga o\'tadi va eslab qoladi', async({tz}, info) => {
    test.skip(isTouch(info), 'telefonda brauzer tanishi umuman ishlatilmaydi');
    await startRecording(tz, info);
    await expect(tz.locator('.tz-dict-rec')).toContainText('Yuklab olish');
    expect(await tz.evaluate(() => localStorage.getItem('toza_live_device'))).toBe('1');
    await shot(tz, info, 'brauzer-xato-model');
  });
});

test('bosib turib yozish: chapga surish bekor qiladi, qisqa bosish rejimni almashtiradi', async({tz}, info) => {
  test.skip(!isTouch(info), 'faqat sensorli ekran');
  const f = (await startRecording(tz, info))!;
  await expect(tz.locator('.tz-hold')).toBeVisible();
  await shot(tz, info, 'bosib-turish');
  await f.move(-160, 0);
  await f.up();
  await expect.poll(() => has(tz, 'rec-cancel')).toBe(true);
  expect(await has(tz, 'voice-sent')).toBe(false);
  await expect(tz.locator('.tz-dict')).toHaveCount(0);

  const g = await finger(tz, tz.locator('.btn-send'));
  await g.up();
  await expect(tz.locator('.tz-hold-toast')).toContainText('Dumaloq video');
  expect((await log(tz)).some(([n, v]) => n === 'mode' && v === 'video')).toBe(true);
});

test('til menyusi ekranga sig\'adi va tilni almashtiradi', async({tz}, info) => {
  test.skip(isTouch(info), 'telefonda yozish paytidagi matn paneli yo\'q');
  const f = await startRecording(tz, info);
  await tz.locator('.tz-dict-rec .tz-dchip', {hasText: '⌃'}).click();
  const menu = tz.locator('.tz-dlang');
  await expect(menu).toBeVisible();
  await expectOnScreen(tz, menu, 'til menyusi');
  await shot(tz, info, 'til-menyusi');
  await menu.locator('button', {hasText: 'Ruscha'}).click();
  await expect(tz.locator('.tz-dict-rec .tz-dchip', {hasText: '⌃'})).toContainText('Rus');
  if(f) await f.up();
});

test('diktovka tugmasi: gapirilgan matn yozish maydoniga tushadi', async({tz}, info) => {
  const btn = tz.locator('.tz-dictbtn');
  await expect(btn).toBeVisible({timeout: 4000});
  await btn.click();
  await expect(tz.locator('.tz-dict-dict')).toBeVisible();
  await expectOnScreen(tz, tz.locator('.tz-dict-dict'), 'diktovka paneli');
  await expect(tz.locator('.input-message-input')).toHaveText(/Salom dunyo/);
  await shot(tz, info, 'diktovka');
  await tz.locator('.tz-dchip-main', {hasText: 'Tayyor'}).click();
  await expect(tz.locator('.tz-dict')).toHaveCount(0);
});

test('kelgan ovozli xabar: model yo\'q bo\'lsa sozlamalar oynasi ochiladi', async({tz}, info) => {
  await tz.evaluate(() => (window as any).__tz.incomingVoice());
  await tz.locator('.tr-btn').click();
  const pop = tz.locator('.tz-stt .tz-pop');
  await expect(pop).toBeVisible();
  const b = (await pop.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, 'oyna eni ekranga sig\'ishi kerak').toBeLessThanOrEqual(tz.viewportSize()!.width + 0.5);
  await shot(tz, info, 'stt-sozlamalar');
});

test.describe('model yuklangan', () => {
  test.use({modelReady: true});
  test('kelgan ovozli xabar shu qurilmada matnga aylanadi', async({tz}, info) => {
    await tz.evaluate(() => (window as any).__tz.incomingVoice());
    await tz.locator('.tr-btn').click();
    await expect(tz.locator('.bubble .tr')).toHaveText(/salom dunyo/i, {timeout: 15_000});
    await shot(tz, info, 'kelgan-ovoz-matn');
  });
});
