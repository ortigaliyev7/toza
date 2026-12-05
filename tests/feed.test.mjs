// «Yangiliklar» lentasi mantig'i. Ishga tushirish: node --experimental-strip-types --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';

import {pickChannels, mergePosts, postTime, shortCount, mediaLabel, mediaSize, fitBox} from '../overlay/src/lib/toza/feed-core.ts';

const NOW = 1_800_000_000;

test('kanallar: yangisi birinchi, eskisi va takrori tashlanadi', () => {
  const list = [
    {peerId: -1, title: 'A', lastDate: NOW - 3600},
    {peerId: -2, title: 'B', lastDate: NOW - 60},
    {peerId: -3, title: 'Eski', lastDate: NOW - 40 * 86400},
    {peerId: -2, title: 'B takror', lastDate: NOW - 60},
    {peerId: -4, title: 'Ovozsiz', lastDate: NOW - 100, muted: true}
  ];
  assert.deepEqual(pickChannels(list, {now: NOW, maxAgeDays: 14}).map((c) => c.title), ['B', 'Ovozsiz', 'A']);
  assert.deepEqual(pickChannels(list, {now: NOW, maxAgeDays: 14, includeMuted: false}).map((c) => c.title), ['B', 'A']);
  assert.equal(pickChannels(list, {now: NOW}).length, 4);
});

test('postlar bitta lentada: albom bitta, xizmat xabari yo\'q, yangisi tepada', () => {
  const a = [
    {peerId: -1, mid: 10, date: NOW - 500, message: 'birinchi'},
    {peerId: -1, mid: 11, date: NOW - 100, grouped_id: 'g1', media: {_: 'messageMediaPhoto'}},
    {peerId: -1, mid: 12, date: NOW - 100, grouped_id: 'g1', media: {_: 'messageMediaPhoto'}, message: 'albom matni', views: 50},
    {peerId: -1, mid: 13, date: NOW - 90, service: true}
  ];
  const b = [{peerId: -2, mid: 5, date: NOW - 200, message: 'B kanal', views: 7}, {peerId: -2, mid: 5, date: NOW - 200, message: 'takror'}];
  const feed = mergePosts([a, b], {[-1]: 10, [-2]: 9});
  assert.deepEqual(feed.map((p) => p.message), ['albom matni', 'B kanal', 'birinchi']);
  assert.equal(feed[0].album.length, 2);
  assert.equal(feed[0].mid, 12);
  assert.equal(feed[0].views, 50);
  assert.equal(feed[0].unread, true);           // 12 > 10
  assert.equal(feed[1].unread, false);          // 5 <= 9
  assert.equal(feed[2].unread, false);          // 10 <= 10
});

test('postlar: eski sana chegarasi va bo\'sh ro\'yxat', () => {
  assert.deepEqual(mergePosts([]), []);
  assert.deepEqual(mergePosts([[{peerId: -1, mid: 1, date: NOW - 99999, message: 'x'}]], {}, NOW - 1000), []);
  assert.equal(mergePosts([[{peerId: -1, mid: 1, date: NOW, message: 'x'}]])[0].unread, false);   // o'qilgani noma'lum — yangi demaymiz
});

test('vaqt yozuvi', () => {
  assert.equal(postTime(NOW - 10, NOW, 0), 'hozir');
  assert.equal(postTime(NOW - 300, NOW, 0), '5 daq');
  const noon = Date.UTC(2026, 11, 4, 12) / 1000;
  assert.equal(postTime(noon - 3 * 3600, noon, 0), '3 soat');
  assert.equal(postTime(noon - 20 * 3600, noon, 0), 'kecha');
  assert.equal(postTime(Date.UTC(2026, 10, 12, 8) / 1000, noon, 0), '12 noy');
  assert.equal(postTime(Date.UTC(2025, 11, 12, 8) / 1000, noon, 0), '12 dek 2025');
  // Toshkent (UTC+5): 23:30 UTC = ertasi 04:30 — «kecha» emas, bugun
  assert.equal(postTime(Date.UTC(2026, 11, 3, 20) / 1000, Date.UTC(2026, 11, 3, 23, 30) / 1000, -300), '3 soat');
});

test('son yozuvi', () => {
  assert.equal(shortCount(0), '0');
  assert.equal(shortCount(950), '950');
  assert.equal(shortCount(12_400), '12,4 ming');
  assert.equal(shortCount(250_000), '250 ming');
  assert.equal(shortCount(3_200_000), '3,2 mln');
});

test('media yozuvi va o\'lchami', () => {
  const video = {_: 'messageMediaDocument', document: {thumbs: [{}], attributes: [{_: 'documentAttributeVideo', w: 1280, h: 720, pFlags: {}}]}};
  assert.equal(mediaLabel(video), 'Video');
  assert.equal(mediaLabel({_: 'messageMediaDocument', document: {attributes: [{_: 'documentAttributeAudio', pFlags: {voice: true}}]}}), 'Ovozli xabar');
  assert.equal(mediaLabel({_: 'messageMediaPoll'}), 'So\'rovnoma');
  assert.equal(mediaLabel(undefined), '');
  assert.deepEqual(mediaSize(video)?.w, 1280);
  const photo = {_: 'messageMediaPhoto', photo: {sizes: [{type: 's', w: 90, h: 60}, {type: 'y', w: 1280, h: 853}, {type: 'i'}]}};
  assert.deepEqual([mediaSize(photo)?.w, mediaSize(photo)?.h], [1280, 853]);
  assert.equal(mediaSize({_: 'messageMediaPoll'}), null);
  assert.deepEqual(fitBox(1000, 5000, 360), {w: 360, h: 450});   // juda uzun rasm cheklanadi
  assert.deepEqual(fitBox(1000, 100, 360), {w: 360, h: 180});
  assert.deepEqual(fitBox(1280, 720, 360), {w: 360, h: 203});
});
