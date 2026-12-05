// Toza dizayn tizimi yadrosi: vaqtlar, prujina, animatsiya darajasi, surish va tortish. Ishga tushirish: node --experimental-strip-types --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ACCENT, DARK, LIGHT, MOTION, PRESS_SCALE, SWIPE, framesSlow, motionTier, overshoot, paletteFor, pullProgress, springCss, springPoints, swipeIntent, swipeOffset, swipeRelease
} from '../overlay/src/lib/toza/ds-core.ts';

test('vaqtlar talab qilingan oraliqlarda', () => {
  assert.ok(MOTION.press >= 100 && MOTION.press <= 150);
  assert.ok(MOTION.micro >= 150 && MOTION.micro <= 200);
  assert.ok(MOTION.chat >= 250 && MOTION.chat <= 350);
  assert.ok(MOTION.sheet >= 300 && MOTION.sheet <= 400);
  assert.ok(MOTION.page >= 300 && MOTION.page <= 450);
  assert.ok(Object.values(MOTION).every((v) => v <= 450));
  assert.equal(PRESS_SCALE, 0.97);
});

test('prujina: 0 dan boshlanib 1 da tugaydi, ortiqcha sakrashsiz', () => {
  const snappy = springPoints(520, 38), smooth = springPoints(300, 2 * Math.sqrt(300));
  for(const p of [snappy, smooth]) { assert.equal(p[0], 0); assert.equal(p.at(-1), 1); }
  assert.ok(overshoot(snappy) > 0 && overshoot(snappy) <= 0.03, 'tezkor prujina 3% dan oshmasin: ' + overshoot(snappy));
  assert.equal(overshoot(smooth), 0, 'yumshoq prujina umuman sakramasin');
  assert.match(springCss(snappy), /^linear\(0, [\d., ]+, 1\)$/);
});

test('animatsiya darajasi: Reduce Motion, kuchsiz qurilma, qo\'lda tanlash', () => {
  assert.equal(motionTier({reduce: true, forced: 'full'}), 'off');
  assert.equal(motionTier({twebLevel: 0}), 'off');
  assert.equal(motionTier({twebLevel: 1}), 'lite');
  assert.equal(motionTier({cores: 8, memory: 8}), 'full');
  assert.equal(motionTier({cores: 4, memory: 3}), 'lite');
  assert.equal(motionTier({cores: 8, memory: 2}), 'lite');
  assert.equal(motionTier({cores: 8, memory: 8, saveData: true}), 'lite');
  assert.equal(motionTier({cores: 8, memory: 8, lowBattery: true}), 'lite');
  assert.equal(motionTier({cores: 2, memory: 1, forced: 'full'}), 'full');
  assert.equal(motionTier({cores: 8, memory: 8, forced: 'lite'}), 'lite');
  assert.equal(motionTier({cores: 4}), 'full');            // iPhone Safari: xotira noma'lum, 4 yadro — to'liq
  assert.equal(motionTier({cores: 2}), 'lite');
  assert.equal(motionTier({}), 'full');                  // ma'lumot yo'q (iPhone Safari): to'liq
});

test('kadrlar sekinligi', () => {
  assert.equal(framesSlow(Array(60).fill(16.7)), false);
  assert.equal(framesSlow(Array(60).fill(33)), true);
  assert.equal(framesSlow([40, 40]), false);              // juda kam ma'lumot
});

test('ranglar: iOS ko\'k, grafit tungi, foydalanuvchi mavzusi saqlanadi', () => {
  assert.equal(ACCENT, '#0A84FF');
  const day = paletteFor({night: false, themeName: 'day', accent: 'ios', surfaces: true});
  assert.equal(day['primary-color'], ACCENT);
  assert.equal(day['background-color'], LIGHT['background-color']);
  const night = paletteFor({night: true, themeName: 'night', accent: 'ios', surfaces: true});
  assert.notEqual(night['background-color'].toLowerCase(), '#000000');
  assert.equal(night['surface-color'], DARK['surface-color']);
  const tinted = paletteFor({night: true, themeName: 'tinted', accent: 'ios', surfaces: true});
  assert.deepEqual(Object.keys(tinted), ['primary-color']);      // rangli mavzu foni o'zgarmaydi
  assert.deepEqual(paletteFor({night: false, accent: 'theme', surfaces: false}), {});
});

test('surish: yo\'nalish, qarshilik, qo\'yib yuborish', () => {
  assert.equal(swipeIntent(3, 2), 'wait');
  assert.equal(swipeIntent(-30, 5), 'swipe');
  assert.equal(swipeIntent(30, 5), 'scroll');          // o'ngga — surish emas
  assert.equal(swipeIntent(-12, 20), 'scroll');        // ko'proq vertikal
  assert.equal(swipeOffset(-100, 400), -100);
  assert.equal(swipeOffset(50, 400), 0);
  const far = swipeOffset(-1000, 400);
  assert.ok(far < -SWIPE.action * 2 && far > -400, 'qarshilik bilan qator kengligidan oshmaydi: ' + far);
  assert.equal(swipeRelease(-30, 400, 0), 'close');
  assert.equal(swipeRelease(-120, 400, 0), 'open');
  assert.equal(swipeRelease(-300, 400, 0), 'full');
  assert.equal(swipeRelease(-60, 400, -1.2), 'open');  // tez surildi
  assert.equal(swipeRelease(-120, 400, 0.8), 'close'); // tez qaytarildi
});

test('tortib yangilash', () => {
  assert.equal(pullProgress(-20).offset, 0);
  assert.equal(pullProgress(30).ready, false);
  assert.equal(pullProgress(200).ready, true);
  assert.ok(pullProgress(5000).offset <= 110);
});
