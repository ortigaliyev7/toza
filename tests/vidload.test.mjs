// Video yuklanish foizi mantiqi. Ishga tushirish: node --experimental-strip-types --test tests/*.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {loadedFraction, aheadSec, pctOf, fmtMB, ringLabel, chipState, isStalled, rangesOf, STALL_MS} from '../overlay/src/lib/toza/vidload-core.ts';

test('yuklangan qism: bo\'laklar yig\'indisi, ustma-ust tushganlari bir marta', () => {
  assert.equal(loadedFraction([[0, 25]], 100), 0.25);
  assert.equal(loadedFraction([[0, 20], [10, 30], [50, 60]], 100), 0.4);
  assert.equal(loadedFraction([[50, 60], [0, 10]], 100), 0.2);
  assert.equal(loadedFraction([[0, 10]], NaN), 0);
  assert.equal(loadedFraction([[0, 10]], Infinity), 0);
  assert.equal(loadedFraction([[0, 200]], 100), 1);
});

test('oldinda tayyor soniyalar', () => {
  assert.equal(aheadSec([[0, 30]], 10), 20);
  assert.equal(aheadSec([[0, 5], [40, 60]], 45), 15);
  assert.equal(aheadSec([[0, 5]], 20), 0);
});

test('foiz: 99.5% dan yuqorisi 100, qolgani pastga yaxlitlanadi', () => {
  assert.equal(pctOf(0.371), 37);
  assert.equal(pctOf(0.996), 100);
  assert.equal(pctOf(0.994), 99);
  assert.equal(pctOf(-1), 0);
});

test('hajm va halqa yozuvi', () => {
  assert.equal(fmtMB(3.1 * 1048576), '3.1 MB');
  assert.equal(fmtMB(25 * 1048576), '25 MB');
  assert.equal(fmtMB(300 * 1024), '300 KB');
  assert.equal(ringLabel(3.1 * 1048576, 8.4 * 1048576), '36% · 3.1 MB / 8.4 MB');
  assert.equal(ringLabel(5, 0), '');
});

test('ko\'rish oynasidagi yozuv', () => {
  assert.deepEqual(chipState({fraction: 0.37, waiting: false, ahead: 5, paused: false}), {text: 'Yuklandi 37%', show: true, waiting: false});
  assert.deepEqual(chipState({fraction: 0.37, waiting: true, ahead: 0, paused: false}), {text: 'Yuklanmoqda… 37%', show: true, waiting: true});
  assert.equal(chipState({fraction: 1, waiting: true, ahead: 0, paused: false}).show, false);
});

test('oqim qotishi: kutishda yuklanish o\'smasa', () => {
  assert.equal(isStalled({waitingSince: 0, lastGrowth: 0, now: 1e9}), false);
  assert.equal(isStalled({waitingSince: 1000, lastGrowth: 1000, now: 1000 + STALL_MS - 1}), false);
  assert.equal(isStalled({waitingSince: 1000, lastGrowth: 1000, now: 1000 + STALL_MS}), true);
  assert.equal(isStalled({waitingSince: 1000, lastGrowth: 9000, now: 1000 + STALL_MS}), false);
});

test('buffered → massiv', () => {
  const b = {length: 2, start: (i) => [0, 10][i], end: (i) => [5, 20][i]};
  assert.deepEqual(rangesOf(b), [[0, 5], [10, 20]]);
  assert.deepEqual(rangesOf(null), []);
});
