// Ovozni matnga aylantirish mantiqi. Ishga tushirish: node --experimental-strip-types --test tests/*.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  STT_DEFAULTS, normPrefs, speechLang, whisperLang, trialFrom, telegramAllowed, isQuotaError, chooseEngine, cleanText, joinSpeech, capitalize, TextCache, levelFrom
} from '../overlay/src/lib/toza/stt-core.ts';

test('sozlamalar: noto\'g\'ri qiymatlar standartga qaytadi', () => {
  assert.deepEqual(normPrefs(null), STT_DEFAULTS);
  assert.deepEqual(normPrefs({engine: 'x', lang: 'zz', model: 'huge', live: 'ha'}), STT_DEFAULTS);
  assert.deepEqual(normPrefs({engine: 'device', lang: 'uz', model: 'small', live: false, button: false}),
    {engine: 'device', lang: 'uz', model: 'small', live: false, button: false});
});

test('diktovka tili: avtomatikda interfeys tili, bo\'lmasa o\'zbekcha', () => {
  assert.equal(speechLang('ru'), 'ru-RU');
  assert.equal(speechLang('auto', 'ru-RU'), 'ru-RU');
  assert.equal(speechLang('auto', 'de-DE'), 'uz-UZ');
  assert.equal(speechLang('auto', ''), 'uz-UZ');
  assert.equal(whisperLang('uz'), 'uzbek');
  assert.equal(whisperLang('auto'), null);
});

test('Telegram bepul urinishlari', () => {
  assert.equal(trialFrom({text: 'a'}), undefined);
  assert.deepEqual(trialFrom({trial_remains_num: 2, trial_remains_until_date: 100}), {left: 2, until: 100});
  assert.equal(telegramAllowed(true, {left: 0, until: 999}, 10), true);
  assert.equal(telegramAllowed(false, undefined, 10), true);
  assert.equal(telegramAllowed(false, {left: 0, until: 999}, 10), false);
  assert.equal(telegramAllowed(false, {left: 0, until: 999}, 1000), true);   // hafta yangilandi
  assert.ok(isQuotaError('PREMIUM_ACCOUNT_REQUIRED'));
  assert.ok(!isQuotaError('FLOOD_WAIT_5'));
});

test('yo\'l tanlash', () => {
  const base = {engine: 'auto', premium: false, now: 10, modelReady: false};
  assert.equal(chooseEngine(base), 'telegram');
  assert.equal(chooseEngine({...base, trial: {left: 0, until: 99}}), 'need-model');
  assert.equal(chooseEngine({...base, trial: {left: 0, until: 99}, modelReady: true}), 'device');
  assert.equal(chooseEngine({...base, serverFailed: true, modelReady: true}), 'device');
  assert.equal(chooseEngine({...base, engine: 'device', premium: true}), 'need-model');
  assert.equal(chooseEngine({...base, engine: 'telegram', trial: {left: 0, until: 99}}), 'telegram');
  assert.equal(chooseEngine({...base, engine: 'telegram', serverFailed: true, modelReady: true}), 'need-model');
});

test('matnni tozalash', () => {
  assert.equal(cleanText('  [Musiqa] Salom ,  qalaysan ? '), 'Salom, qalaysan?');
  assert.equal(cleanText('Salom. Salom. Qalaysan?'), 'Salom. Qalaysan?');
  assert.equal(cleanText('ха ха ха ха ха ладно'), 'ха ладно');
  assert.equal(cleanText('ha ha yaxshi'), 'ha ha yaxshi');
});

test('diktovka bo\'laklari', () => {
  assert.deepEqual(joinSpeech([' salom ', 'qalaysan'], ' yaxshi '), {text: 'salom qalaysan', interim: 'yaxshi'});
  assert.equal(capitalize(' salom'), 'Salom');
  assert.equal(capitalize('ўзбек'), 'Ўзбек');
});

test('LRU kesh', () => {
  const c = new TextCache([], 2);
  c.set('a', '1'); c.set('b', '2'); c.get('a'); c.set('c', '3');
  assert.equal(c.get('b'), undefined);
  assert.equal(c.get('a'), '1');
  assert.deepEqual(new TextCache(c.toJSON()).get('c'), '3');
});

test('ovoz balandligi', () => {
  const silent = new Uint8Array(256).fill(128);
  assert.equal(levelFrom(silent), 0);
  const loud = Uint8Array.from({length: 256}, (_, i) => i % 2 ? 228 : 28);
  const l1 = levelFrom(loud);
  assert.ok(l1 > 0.3 && l1 <= 1);
  assert.ok(levelFrom(silent, l1) < l1);
});

test('qayta namunalash, jimlik va o\'ylab topilgan matn', async() => {
  const {resample, rms, isHallucination, cleanText: clean} = await import('../overlay/src/lib/toza/stt-core.ts');
  const a = Float32Array.from({length: 480}, (_, i) => i / 480);
  const b = resample(a, 48000, 16000);
  assert.equal(b.length, 160);
  assert.ok(Math.abs(b[80] - 0.5) < 0.01);
  assert.equal(rms(new Float32Array(100)), 0);
  assert.ok(isHallucination('Продолжение следует...'));
  assert.ok(isHallucination(' Thank you for watching!'));
  assert.equal(clean('Субтитры сделал DimaTorzok'), '');
  assert.equal(clean('Salom, yaxshimisiz?'), 'Salom, yaxshimisiz?');
});
