// Tozachi 3D: toza matematika (WebGL va DOM'siz, node sinovlarida tekshiriladi).
//  - SDF shakllar: har bir qism «masofa funksiyasi» bilan tasvirlanadi, `meshSdf` undan silliq to'r (mesh) yasaydi. Shuning uchun
//    tayyor 3D fayl va og'ir kutubxona yuklanmaydi: butun personaj shu koddan bir marta yasaladi.
//  - Matritsa, prujina (holatlar orasida silliq o'tish) va har bir harakatning pozasi.
import type {Motion, Micro} from './mascot-core';

// ---------------------------------------------------------------- masofa funksiyalari
export type Sdf = (x: number, y: number, z: number) => number;
export type V3 = [number, number, number];
const {abs, cos, hypot, max, min, sin, sqrt, PI} = Math;
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const ball = (cx: number, cy: number, cz: number, r: number): Sdf => (x, y, z) => hypot(x - cx, y - cy, z - cz) - r;
export const egg = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Sdf => (x, y, z) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
/** Ikki uchi har xil qalinlikdagi kapsula (qo'l, oyoq, tayoqcha). */
export const pill = (a: V3, b: V3, ra: number, rb = ra): Sdf => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz || 1;
  return (x, y, z) => {
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / L, 0, 1);
    return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (ra + (rb - ra) * t);
  };
};
export const box = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r: number): Sdf => (x, y, z) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
/** Yotiq halqa (y o'qi atrofida), ellips bo'lishi mumkin. */
export const ring = (cy: number, rx: number, rz: number, r: number, h = r): Sdf => (x, y, z) => {
  const k = hypot(x / rx, z / rz) || 1e-6;
  const d = (k - 1) * min(rx, rz), e = (y - cy) * r / h;
  return hypot(d, e) - r;
};
/** Tikka halqa (z o'qi atrofida): ko'zoynak gardishi, soat. */
export const hoop = (cx: number, cy: number, cz: number, R: number, r: number): Sdf => (x, y, z) => hypot(hypot(x - cx, y - cy) - R, z - cz) - r;
export const disc = (cx: number, cy: number, cz: number, R: number, h: number, r: number): Sdf => (x, y, z) => {
  const a = hypot(x - cx, y - cy) - R + r, b = abs(z - cz) - h + r;
  return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r;
};
export const join = (k: number, ...f: Sdf[]): Sdf => (x, y, z) => {
  let d = f[0](x, y, z);
  for(let i = 1; i < f.length; i++) { const e = f[i](x, y, z); if(k) { const h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k / 4; } else d = min(d, e); }
  return d;
};
export const cut = (k: number, a: Sdf, b: Sdf): Sdf => (x, y, z) => { const d = a(x, y, z), e = -b(x, y, z), h = k ? max(k - abs(d - e), 0) / k : 0; return max(d, e) + h * h * k / 4; };
export const both = (k: number, a: Sdf, b: Sdf): Sdf => (x, y, z) => { const d = a(x, y, z), e = b(x, y, z), h = k ? max(k - abs(d - e), 0) / k : 0; return max(d, e) + h * h * k / 4; };
/** Egri chiziq bo'ylab ingichkalashib boradigan shakl (alanga uchi, sharf dumi). */
export const sweep = (pts: V3[], r: (t: number) => number, n = 16, k = 0.05): Sdf => {
  const c: number[][] = [];
  const bez = (t: number): V3 => {                                           // istalgan tartibli Bezier
    let q = pts.map((p) => [...p] as V3);
    while(q.length > 1) q = q.slice(1).map((p, i) => [0, 1, 2].map((j) => q[i][j] + (p[j] - q[i][j]) * t) as V3);
    return q[0];
  };
  for(let i = 0; i <= n; i++) c.push([...bez(i / n), r(i / n)]);
  const segs = c.slice(1).map((b, i) => pill(c[i].slice(0, 3) as V3, b.slice(0, 3) as V3, c[i][3], b[3]));
  return join(k, ...segs);
};
export const strokes = (lines: [number, number][][], r: number, z = 0): Sdf =>
  join(0, ...lines.flatMap((l) => l.slice(1).map((b, i) => pill([l[i][0], l[i][1], z], [b[0], b[1], z], r))));
type Sdf2 = (x: number, y: number) => number;
export const extrude = (f: Sdf2, cz: number, h: number, r: number): Sdf => (x, y, z) => {
  const a = f(x, y) + r, b = abs(z - cz) - h + r;
  return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r;
};
/** To'rt uchli yulduzcha (Toza belgisi). */
export const star2 = (cx: number, cy: number, R: number): Sdf2 => (x, y) => {
  const a = abs(x - cx) / R, b = abs(y - cy) / R;
  return (sqrt(a) + sqrt(b) - 1) * R * 0.42 * (0.6 + sqrt(min(a, b)));
};
export const heart2 = (cx: number, cy: number, s: number): Sdf2 => (px, py) => {
  const x = abs(px - cx) / s, y = (py - cy) / s + 0.55;
  const dot2 = (a: number, b: number) => a * a + b * b;
  if(y + x > 1) return (sqrt(dot2(x - 0.25, y - 0.75)) - sqrt(2) / 4) * s;
  const m = 0.5 * max(x + y, 0);
  return sqrt(min(dot2(x, y - 1), dot2(x - m, y - m))) * Math.sign(x - y) * s;
};

// ---------------------------------------------------------------- SDF → to'r (naive surface nets)
export type Mesh = {pos: Float32Array; nor: Float32Array; ao: Float32Array; idx: Uint16Array};
/** `cell` — katak kattaligi (kichik = silliqroq, sekinroq). `shade` — yonidagi shakl: unga yaqin joylar soyada qoladi. */
export function meshSdf(f: Sdf, lo: V3, hi: V3, cell: number, shade?: Sdf): Mesh {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 2);
  const [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const g = new Float32Array(nx * ny * nz);
  for(let k = 0, i = 0; k < nz; k++) for(let j = 0; j < ny; j++) for(let q = 0; q < nx; q++, i++)
    g[i] = f(lo[0] + q * cell, lo[1] + j * cell, lo[2] + k * cell);
  const at = new Int32Array(g.length).fill(-1);
  const pos: number[] = [], idx: number[] = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for(let k = 0; k < nz - 1; k++) for(let j = 0; j < ny - 1; j++) for(let q = 0; q < nx - 1; q++) {
    const i = q + j * sy + k * sz;
    let m = 0;
    for(let c = 0; c < 8; c++) if(g[i + corner[c]] < 0) m |= 1 << c;
    if(m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, w = 0;
    for(const [a, b] of edges) {
      if(((m >> a) & 1) === ((m >> b) & 1)) continue;
      const va = g[i + corner[a]], t = va / (va - g[i + corner[b]]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      w++;
    }
    at[i] = pos.length / 3;
    pos.push(lo[0] + (q + x / w) * cell, lo[1] + (j + y / w) * cell, lo[2] + (k + z / w) * cell);
  }
  const quad = (i: number, a: number, b: number, neg: boolean) => {
    const p = at[i - a - b], q = at[i - b], r = at[i], s = at[i - a];
    if(p < 0 || q < 0 || r < 0 || s < 0) return;
    if(neg) idx.push(p, q, r, p, r, s); else idx.push(p, r, q, p, s, r);
  };
  for(let k = 1; k < nz - 1; k++) for(let j = 1; j < ny - 1; j++) for(let q = 1; q < nx - 1; q++) {
    const i = q + j * sy + k * sz, s = g[i] < 0;
    if(s !== g[i + sx] < 0) quad(i, sy, sz, s);
    if(s !== g[i + sy] < 0) quad(i, sz, sx, s);
    if(s !== g[i + sz] < 0) quad(i, sx, sy, s);
  }
  const P = new Float32Array(pos), N = new Float32Array(pos.length), A = new Float32Array(pos.length / 3), e = cell * 0.35;
  for(let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
    const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    // nuqtani sirtga aniq tushiramiz: katak izlari ko'rinmaydi
    const d = clamp(f(x, y, z), -cell / 2, cell / 2);
    P[i] = x - a * d; P[i + 1] = y - b * d; P[i + 2] = z - c * d;
    N[i] = a; N[i + 1] = b; N[i + 2] = c;
    A[i / 3] = shade ? 0.45 + 0.55 * smooth(0, 0.13, shade(x + a * 0.05, y + b * 0.05, z + c * 0.05)) : 1;
  }
  return {pos: P, nor: N, ao: A, idx: new Uint16Array(idx)};
}

// ---------------------------------------------------------------- matritsa (ustun bo'yicha, WebGL tartibi)
export type M4 = Float32Array;
export const ident = (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for(let c = 0; c < 4; c++) for(let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
const move = (x: number, y: number, z: number) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
/** Bir nuqta atrofida burish va cho'zish: joylashtirish × Ry × Rx × Rz × masshtab × (−nuqta). */
export function bone(parent: M4, at: V3, rot: V3 = [0, 0, 0], scale: number | V3 = 1, pivot: V3 = at): M4 {
  const [cx, sx, cy, sy, cz, sz] = [cos(rot[0]), sin(rot[0]), cos(rot[1]), sin(rot[1]), cos(rot[2]), sin(rot[2])];
  const [a, b, c] = typeof scale === 'number' ? [scale, scale, scale] : scale;
  const m = new Float32Array([
    (cy * cz + sy * sx * sz) * a, cx * sz * a, (-sy * cz + cy * sx * sz) * a, 0,
    (-cy * sz + sy * sx * cz) * b, cx * cz * b, (sy * sz + cy * sx * cz) * b, 0,
    sy * cx * c, -sx * c, cy * cx * c, 0,
    at[0], at[1], at[2], 1]);
  return mul(parent, mul(m, move(-pivot[0], -pivot[1], -pivot[2])));
}
export const point = (m: M4, p: V3): V3 => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) as V3;

// ---------------------------------------------------------------- poza va harakatlar
/** Bo'g'inlar: tana joyi va burilishi, bosh, qo'llar (ko'tarish/oldinga), oyoqlar, siqilish. */
export const JOINTS = ['x', 'y', 'yaw', 'pitch', 'roll', 'sq', 'hy', 'hp', 'hr', 'la', 'lf', 'ra', 'rf', 'll', 'rl', 'tail'] as const;
export type Joint = typeof JOINTS[number];
export type Pose = Record<Joint, number>;
export const REST: Pose = {x: 0, y: 0, yaw: 0.3, pitch: 0, roll: 0, sq: 0, hy: 0, hp: 0, hr: 0, la: 0.5, lf: 0, ra: 0.5, rf: 0, ll: 0, rl: 0, tail: 0};
const arc = (t: number) => t < 0 || t > 1 ? 0 : 4 * t * (1 - t);              // sakrash yoyi

/** Harakatning `t` soniyadagi pozasi. `amp` — kuchi (0.55…1.4). Nafas olish doim qo'shiladi. */
export function poseFor(motion: Motion, t: number, amp: number, breath: number, micro?: Micro | ''): Pose {
  const p: Pose = {...REST};
  const w = (hz: number, ph = 0) => sin(t * hz * 2 * PI + ph);
  p.sq = sin(breath * 2 * PI / 3.6) * 0.014 * amp;
  p.la += sin(breath * 2 * PI / 3.6) * 0.04; p.ra += sin(breath * 2 * PI / 3.6 + 0.5) * 0.04;
  p.hp = sin(breath * 2 * PI / 3.6 + 0.8) * 0.02;
  p.tail = sin(breath * 1.7) * 0.12;
  const jump = (at: number, len: number, h: number) => {
    const u = (t - at) / len;
    p.y += arc(u) * h * amp;
    if(u > -0.25 && u < 0) p.sq -= 0.1 * (u + 0.25) * 4;                       // sakrashdan oldin cho'kadi
    if(u > 0 && u < 0.6) p.sq += 0.06;
    if(u > 1 && u < 1.35) p.sq -= 0.1 * (1.35 - u) / 0.35;                     // qo'nganda yumshoq siqiladi
    if(u > 0 && u < 1) { p.tail += 0.5; p.ll += 0.25; p.rl -= 0.15; }
  };
  switch(motion) {
    case 'idle':
      if(micro === 'tilt_left') p.hr = 0.2 * amp;
      if(micro === 'tilt_right') p.hr = -0.2 * amp;
      if(micro === 'stretch') { p.la = p.ra = 2.15; p.hp = -0.2; p.sq += 0.05; }
      if(micro === 'yawn') { p.hp = -0.22; p.ra = 1.9; p.rf = 0.9; }
      if(micro === 'hop') jump(0.12, 0.4, 0.14);
      if(micro === 'wiggle') { p.roll = w(1.6) * 0.07 * amp; p.hr = -w(1.6) * 0.1; }
      break;
    case 'bounce': case 'catch':
      jump(0.12, 0.42, 0.22); jump(0.76, 0.42, 0.18);
      p.la = p.ra = motion === 'catch' ? 1.5 : 1.7 + w(2.5) * 0.35;
      if(motion === 'catch') p.lf = p.rf = 0.9;
      break;
    case 'jump': jump(0.16, 0.62, 0.5); p.la = p.ra = t < 0.9 ? 2.1 : 1; p.hp = -0.12; break;
    case 'hop': jump(0.08, 0.4, 0.24); p.la = p.ra = 1; break;
    case 'spin': p.yaw += smooth(0.1, 1, t) * 2 * PI + smooth(1.15, 2.05, t) * 2 * PI; jump(0.12, 0.8, 0.3); jump(1.15, 0.8, 0.3); p.la = p.ra = 2; break;
    case 'wave': p.ra = 2.0 + w(2.1) * 0.24; p.rf = 0.3; p.hr = -0.12 * amp; p.roll = -0.04; p.yaw = 0.16; break;
    case 'type': p.la = p.ra = 0.35; p.lf = 1.05 + w(4) * 0.13; p.rf = 1.05 - w(4) * 0.13; p.hp = 0.2; p.yaw = 0.42; p.hy = w(0.35) * 0.12; break;
    case 'nod': p.hp = 0.1 + abs(w(1)) * 0.22; p.ra = 0.5; p.rf = 1.1 + w(2.6) * 0.15; break;
    case 'shake': p.hy = w(1.5) * 0.42 * amp; p.hr = 0.08; p.la = p.ra = 1.1; break;
    case 'sway': p.roll = w(0.4) * 0.05 * amp; p.hr = w(0.4, 0.6) * 0.1; break;
    case 'sweep': p.rf = 0.75 + w(1) * 0.3; p.lf = 0.8 + w(1) * 0.2; p.yaw = 0.35 + w(1) * 0.22; p.roll = w(1) * 0.05; p.hp = 0.14; break;
    case 'droop': p.hp = 0.3; p.hr = 0.1; p.la = p.ra = 0.25; p.sq -= 0.02; break;
    case 'float': p.y = 0.12 + w(0.6) * 0.06 * amp; p.la = p.ra = 1.9; p.hp = -0.18; p.tail += 0.3; break;
    case 'tremble': p.x = w(9) * 0.012; p.la = p.ra = 0.9; p.lf = p.rf = 0.9; p.hp = 0.06; break;
    case 'tilt': p.hr = 0.2 * amp; p.hp = -0.08; p.ra = 0.7; p.rf = 1.9; p.hy = 0.12; break;
    case 'lean': p.pitch = 0.1 * amp; p.yaw = 0.32; p.ra = 0.3; p.rf = 1.7; p.hy = -0.05 + w(0.5) * 0.22; break;
    case 'throw': {
      const u = smooth(0.05, 0.28, t) - smooth(0.3, 0.55, t);
      p.ra = 0.9 + u * 1.1; p.rf = 0.5 + smooth(0.28, 0.5, t) * 0.9 - smooth(0.9, 1.3, t) * 0.9; p.pitch = smooth(0.28, 0.45, t) * 0.12 - smooth(0.8, 1.2, t) * 0.12;
      p.roll = u * 0.1; p.la = 0.9; jump(0.7, 0.36, 0.16); break;
    }
    case 'walk': p.yaw = 1.05; p.ll = w(1.5) * 0.7; p.rl = -p.ll; p.lf = -w(1.5) * 0.6; p.rf = -p.lf; p.y = abs(w(1.5, PI / 2)) * 0.05; p.roll = w(1.5) * 0.045; p.pitch = 0.05; p.hy = -0.3; p.tail += 0.35; break;
  }
  return p;
}

/** Prujina: har bir bo'g'in joriy joyidan yangi pozaga sakramasdan, yumshoq boradi (harakatlar aralashadi). */
export class Springs {
  v: Pose = {...REST};
  private s = Object.fromEntries(JOINTS.map((j) => [j, 0])) as Pose;
  step(to: Pose, dt: number, k = 260, damp = 24) {
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    this.v.yaw -= Math.round((this.v.yaw - to.yaw) / (2 * PI)) * 2 * PI;       // aylanib bo'lgach orqaga qayta aylanmaydi
    for(let i = 0; i < n; i++) for(const j of JOINTS) {
      this.s[j] += ((to[j] - this.v[j]) * k - this.s[j] * damp) * h;
      this.v[j] += this.s[j] * h;
    }
  }
  /** Darrov shu pozaga (harakat kamaytirilganda va stikerlarda). */
  snap(to: Pose) { this.v = {...to}; for(const j of JOINTS) this.s[j] = 0; }
}
/** Harakat to'xtatilganda ko'rsatiladigan eng ifodali lahza (soniya). */
export const STILL_AT: Partial<Record<Motion, number>> = {wave: 0.12, throw: 0.28, jump: 0.45, bounce: 0.33, catch: 0.33, hop: 0.28, spin: 0, sweep: 0.2, nod: 0.25, float: 0.4};
