// Qo'ng'iroq oynasi: aloqa sifati belgisi va «Toza rejimi» tugmasi (calls.ts).
import {test, expect, shot, expectOnScreen} from './helpers';

test('qo\'ng\'iroq: aloqa belgisi va Toza rejimi tugmasi', async({tz}, info) => {
  await tz.evaluate(() => (window as any).__tz.startCall());
  const chip = tz.locator('.popup-call .tz-callq');
  await expect(chip).toContainText('Aloqa: A\'lo');
  const btn = tz.locator('.popup-call .tz-callsharp');
  await expect(btn).toBeVisible();
  await expectOnScreen(tz, btn, 'Toza rejimi tugmasi');
  await expectOnScreen(tz, chip, 'aloqa belgisi');
  await shot(tz, info, 'qongiroq');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(tz.locator('html')).toHaveClass(/tz-sharp/);
  expect(await tz.evaluate(() => localStorage.getItem('toza_callsharp'))).toBe('1');
  await expect(chip).toContainText('Toza rejimi');
  await shot(tz, info, 'qongiroq-toza-rejimi');
});

test('qo\'ng\'iroq: aloqa yomonlashsa belgi buni ko\'rsatadi', async({tz}, info) => {
  await tz.evaluate(() => (window as any).__tz.startCall({rtt: 1.2, kbps: 60}));
  const chip = tz.locator('.popup-call .tz-callq');
  await expect(chip).toHaveAttribute('data-t', 'bad', {timeout: 12_000});
  await expect(chip).toContainText('Juda zaif');
  await shot(tz, info, 'qongiroq-zaif');
});

test('qo\'ng\'iroq: old/orqa kamera tugmasi faqat kamera yoqilganda chiqadi va ishlaydi', async({tz}, info) => {
  await tz.evaluate(() => {
    navigator.mediaDevices.enumerateDevices = async() => [1, 2].map((i) => ({kind: 'videoinput', deviceId: 'c' + i, label: 'camera ' + i, groupId: ''})) as any;
    (window as any).__call = (window as any).__tz.startCall();
  });
  const flip = tz.locator('.popup-call .tz-callflip');
  await expect(tz.locator('.popup-call .tz-callq')).toBeVisible();
  await expect(flip).toHaveCount(0);                                  // ovozli qo'ng'iroq: tugma yo'q
  await tz.evaluate(() => (window as any).__call.toggleVideoSharing());
  await expect(flip).toBeVisible();
  const b = await expectOnScreen(tz, flip, 'kamera almashtirish tugmasi');
  expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(40);     // barmoq bilan bosish oson
  await shot(tz, info, 'qongiroq-kamera-tugmasi');
  await flip.click();
  await expect(flip).toHaveAttribute('aria-busy', 'true');
  await flip.click({force: true});                                    // ikki marta bosilsa ham bir marta almashadi
  await expect(flip).not.toHaveAttribute('aria-busy', 'true');
  expect(await tz.evaluate(() => (window as any).__tz.log.filter(([n]: any) => n === 'flip').length)).toBe(1);
  await tz.evaluate(() => (window as any).__call.toggleVideoSharing());
  await expect(flip).toBeHidden();
});

test('qo\'ng\'iroq: kamera almashmasa tushunarli xabar chiqadi', async({tz}, info) => {
  await tz.evaluate(() => {
    navigator.mediaDevices.enumerateDevices = async() => [1, 2].map((i) => ({kind: 'videoinput', deviceId: 'c' + i, label: '', groupId: ''})) as any;
    const call = (window as any).__tz.startCall({rtt: 0.06, kbps: 2500, flipFails: true});
    void call.toggleVideoSharing();
  });
  await tz.locator('.popup-call .tz-callflip').click();
  await expect(tz.getByText('Kamera almashmadi')).toBeVisible();
  await shot(tz, info, 'qongiroq-kamera-almashmadi');
});

test('qo\'ng\'iroq: faqat ovozda past kanal bahosi «zaif» deb ko\'rsatilmaydi', async({tz}) => {
  // brauzer faqat ovoz yuborilganda kanalni ~40 kbit/s deb baholaydi: bu aloqa zaif degani emas
  await tz.evaluate(() => (window as any).__tz.startCall({rtt: 0.06, kbps: 40}));
  const chip = tz.locator('.popup-call .tz-callq');
  await expect(chip).toContainText('A\'lo');
  await tz.waitForTimeout(5000);
  await expect(chip).toContainText('A\'lo');
});

test('qo\'ng\'iroq: suhbatdoshga yetib bormayotgan paketlar ham hisobga olinadi', async({tz}) => {
  await tz.evaluate(() => (window as any).__tz.startCall({rtt: 0.06, kbps: 2500, loss: 20}));
  await expect(tz.locator('.popup-call .tz-callq')).toHaveAttribute('data-t', 'bad', {timeout: 12_000});
});

test('video qo\'ng\'iroqda ekran o\'chmaydi, tugagach ruxsat qaytariladi', async({tz}) => {
  await tz.evaluate(() => {
    const w = (window as any).__wake = {on: 0, off: 0};
    Object.defineProperty(navigator, 'wakeLock', {configurable: true, value: {request: async() => { w.on++; return {release: async() => { w.off++; }, addEventListener: () => undefined}; }}});
    (window as any).__call = (window as any).__tz.startCall();
  });
  const wake = () => tz.evaluate(() => (window as any).__wake);
  await expect.poll(wake).toEqual({on: 1, off: 0});
  await tz.evaluate(() => { (window as any).__call.connectionState = (window as any).__tz.CLOSED; });
  await expect.poll(wake).toEqual({on: 1, off: 1});
});
