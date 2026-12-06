// Xavfli fayl va havolalarni aniqlash (guard-core.ts). Ishga tushirish: node --experimental-strip-types --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';

import {analyzeUrl, checkFile, registered, spoofedBrand} from '../overlay/src/lib/toza/guard-core.ts';

const lvl = (u, t) => analyzeUrl(u, t, 'toza.uz').level;

test('fayllar: APK, EXE xavfli; rasm va hujjat emas', () => {
  assert.equal(checkFile('Toza.apk').danger, true);
  assert.equal(checkFile('Toza.apk').app, true);
  assert.equal(checkFile('setup.EXE').danger, true);
  assert.equal(checkFile('setup.EXE').app, false);
  assert.equal(checkFile('rasm.jpg').danger, false);
  assert.equal(checkFile('hisobot.pdf').danger, false);
  assert.equal(checkFile('fayl', 'application/vnd.android.package-archive').danger, true);
  assert.equal(checkFile('x', '', 'xapk').danger, true);
  assert.equal(checkFile('rasm.jpg.apk').disguised, true);
  assert.equal(checkFile('ilova.apk').disguised, false);
});

test('oddiy havolalar ochiladi', () => {
  for(const u of ['https://kun.uz/news/1', 'https://t.me/durov', 'https://telegram.org/faq', 'https://www.google.com/search?q=a',
    'https://youtube.com/watch?v=1', 'https://payme.uz/home', 'https://my.gov.uz', 'https://github.com/x/y', 'http://example.com/', 'tg://resolve?domain=a',
    'mailto:a@b.uz', 'https://toza.uz/x', 'https://uzum.uz/uz/product/1']) {
    assert.equal(lvl(u), 'ok', u);
  }
});

test('fishing: soxta Telegram va banklar bloklanadi', () => {
  for(const u of ['https://telegrarn.org/login', 'https://te1egram-premium.com', 'https://telegram-gift.xyz/claim', 'https://t-me.site/join',
    'https://t.me.login-verify.ru/a', 'https://teleqram.org', 'https://payme-bonus.top/', 'https://uzcard-yutuq.com', 'https://paypa1.com',
    'https://kapitalbank.uz.secure-login.ru/', 'https://telegram.org@evil.ru/', 'javascript:alert(1)', 'https://xn--telegrm-zjg.org/']) {
    assert.equal(lvl(u), 'block', u);
  }
});

test('ogohlantirish: qisqartirilgan, IP, shubhali zona, APK havola', () => {
  assert.equal(lvl('https://bit.ly/3abc'), 'warn');
  assert.equal(lvl('https://clck.ru/xyz'), 'warn');
  assert.equal(lvl('http://185.10.20.30/pay'), 'warn');
  assert.equal(lvl('https://somesite.xyz/'), 'warn');
  const apk = analyzeUrl('https://files.example.com/app/Toza%20Pro.apk');
  assert.equal(apk.level, 'warn');
  assert.equal(apk.kind, 'file');
});

test('yashirin havola: matn bir sayt, ichi boshqa', () => {
  assert.equal(lvl('https://evil.example/', 'telegram.org'), 'block');  // haqiqiy brend nomi ostida
  assert.equal(lvl('https://other.com/', 'kun.uz'), 'warn');
  assert.equal(lvl('https://kun.uz/a', 'kun.uz'), 'ok');
  assert.equal(lvl('https://www.kun.uz/a', 'https://kun.uz/a'), 'ok');
  assert.equal(lvl('https://kun.uz/a', 'Batafsil'), 'ok');
});

test('domen egasi va brend', () => {
  assert.equal(registered('a.b.kun.uz'), 'kun.uz');
  assert.equal(registered('shop.example.com.uz'), 'example.com.uz');
  assert.equal(spoofedBrand('web.telegram.org'), undefined);
  assert.equal(spoofedBrand('telegrarn.org'), 'telegram');
  assert.equal(spoofedBrand('appleseed.org'), undefined);
  assert.equal(spoofedBrand('googleapis.com'), undefined);
});
