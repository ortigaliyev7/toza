// Chatni tez ochish mantiqi. Ishga tushirish: node --experimental-strip-types --test tests/*.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {historyRequest, pickWarm, Recent, allowWarm, PAGE} from '../overlay/src/lib/toza/fastopen-core.ts';
import {MemoryStore} from '../overlay/src/lib/toza/core.ts';

test('o\'qilgan chat oxiridan, ko\'p o\'qilmagani birinchi o\'qilmaganidan so\'raladi (tweb ochadigan joy)', () => {
  assert.deepEqual(historyRequest({peerId: 5, unread: 0, readMaxId: 100, topMessage: 100}), {peerId: 5, limit: PAGE});
  assert.deepEqual(historyRequest({peerId: 5, unread: 1, readMaxId: 99, topMessage: 100}), {peerId: 5, limit: PAGE});
  assert.deepEqual(historyRequest({peerId: -7, unread: 12, readMaxId: 80, topMessage: 92}), {peerId: -7, offsetId: 80, limit: PAGE, backLimit: PAGE});
});

test('oldindan yuklanadigan chatlar: ko\'rinib turgan tepadagilar, keyin oxirgi ochilganlar, takrorsiz', () => {
  assert.deepEqual(pickWarm([1, 2, 3], {'9': 50, '2': 70, '8': 10}, 3), [1, 2, 3, 9, 8]);
  assert.deepEqual(pickWarm([1, 2, 3, 4, 5, 6, 7, 8, 9], {}, 6), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(pickWarm([], {'4': 1}), [4]);
});

test('bir chat qisqa vaqtda qayta so\'ralmaydi', () => {
  let t = 0;
  const r = new Recent(1000, () => t);
  assert.equal(r.take(1), true);
  assert.equal(r.take(1), false);
  t = 1500;
  assert.equal(r.take(1), true);
  r.forget(1);
  assert.equal(r.take(1), true);
});

test('trafik tejash va 2G da oldindan yuklanmaydi', () => {
  assert.equal(allowWarm(undefined), true);
  assert.equal(allowWarm({effectiveType: '4g'}), true);
  assert.equal(allowWarm({saveData: true}), false);
  assert.equal(allowWarm({effectiveType: '2g'}), false);
});

test('forPeer: faqat shu chatning matn yozuvlari (ovoz/fayl bo\'laklarisiz)', async() => {
  const s = new MemoryStore();
  const base = {date: 1, text: 'a', u: 1};
  await s.put({...base, k: '1:1', peerId: '1', mid: 1}, false);
  await s.put({...base, k: '2:1', peerId: '2', mid: 1}, false);
  await s.put({...base, k: 'v:1:2', peerId: '1', mid: 2, voice: {mime: 'audio/ogg', dur: 1, b64: 'AA=='}}, false);
  assert.deepEqual((await s.forPeer('1')).map((m) => m.k), ['1:1']);
});
