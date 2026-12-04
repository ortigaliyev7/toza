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
