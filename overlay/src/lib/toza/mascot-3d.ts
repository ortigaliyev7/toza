// Tozachi 3D: haqiqiy hajmli personaj (WebGL, tashqi kutubxonasiz). Shakllar `mascot-3d-core.ts` dagi SDF'lardan bir marta yasaladi.
//  - Bitta umumiy WebGL maydon bor: har bir Tozachi (meniki, sherigimniki, sozlamadagi namunalar, stikerlar) navbat bilan
//    chizilib, o'z 2D canvas'iga ko'chiriladi. Brauzerning «16 ta WebGL» chegarasiga urilmaydi.
//  - Yuz (ko'z, og'iz, qosh) alohida rasm bo'lib chiziladi va bosh sirtiga yopishtiriladi, shuning uchun har qanday ifoda silliq almashadi.
//  - WebGL bo'lmasa yoki ishdan chiqsa `ready3d()` false: mascot.ts eski SVG personajni ko'rsatadi.
import {
  STILL_AT, Springs, ball, bone, both, box, clamp, cut, disc, egg, extrude, heart2, hoop, ident, join, meshSdf, mul, pill, point, poseFor, ring, smooth, star2, strokes, sweep
} from './mascot-3d-core';
import type {M4, Mesh, Sdf, V3} from './mascot-3d-core';
import type {Look, Micro, Motion, Prop} from './mascot-core';

// ---------------------------------------------------------------- ranglar
type Paint = 'body' | 'accent' | 'dark' | 'white' | 'ink' | 'gold' | 'red' | 'pink' | 'green' | 'wood' | 'sky' | 'glass' | 'steel' | 'black';
const FIXED: Partial<Record<Paint, string>> = {
  white: '#FFFFFF', ink: '#22304A', gold: '#FFC531', red: '#F2435A', pink: '#FF9CC2', green: '#2FBF71', wood: '#B9824E', sky: '#8FD0FF', glass: '#CFEAFF', steel: '#C9D3E0', black: '#20242E'
};
const GLOSS: Partial<Record<Paint, number>> = {body: 0.5, white: 0.5, wood: 0.25, glass: 1.4, gold: 1, steel: 1};
const lin = (hex: string): V3 => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)) as V3; };
const darker = (c: V3): V3 => [c[0] * 0.42, c[1] * 0.42, c[2] * 0.5];

// ---------------------------------------------------------------- shakllar
type Joint = 'root' | 'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR' | 'tail' | 'free';
type Part = {id: string; paint: Paint; at: Joint; f: () => {f: Sdf; lo: V3; hi: V3; cell: number; shade?: Sdf}};
const part = (id: string, paint: Paint, at: Joint, f: () => Sdf, lo: V3, hi: V3, cell: number, shade?: () => Sdf): Part =>
  ({id, paint, at, f: () => ({f: f(), lo, hi, cell, shade: shade?.()})});

// Bosh markazi (0,0,0): eni 1.28, bo'yi 1.12. Tana yerdan 0 dan 0.75 gacha, bosh markazi 1.2 balandlikda.
export const HEAD_Y = 1.28;
const skull = join(0.25, egg(0, 0.02, 0, 0.6, 0.55, 0.55), egg(0, -0.13, 0.02, 0.61, 0.42, 0.53));
const grown = (f: Sdf, d: number): Sdf => (x, y, z) => f(x, y, z) - d;
const hoodShell = grown(skull, 0.075);
const faceHole = egg(0, -0.24, 0.64, 0.61, 0.62, 0.7);
const FLAME: Record<Look['shape'], () => Sdf> = {
  drop: () => sweep([[-0.02, 0.34, -0.1], [0.34, 0.62, -0.1], [0.44, 1.02, -0.04], [0.04, 1.1, 0]], (t) => 0.3 * Math.pow(1 - t, 0.75) + 0.012, 18, 0.06),
  round: () => sweep([[0, 0.42, -0.06], [0.05, 0.72, -0.06], [0.2, 0.86, -0.02], [0.24, 0.74, 0.04]], (t) => 0.22 * (1 - t) + 0.05, 14, 0.08),
  tall: () => sweep([[-0.02, 0.34, -0.1], [0.3, 0.76, -0.1], [0.5, 1.16, -0.04], [0.02, 1.34, 0]], (t) => 0.32 * Math.pow(1 - t, 0.8) + 0.012, 20, 0.06)
};
const hood = (shape: Look['shape'], flame: boolean) => {
  const base = flame ? join(0.22, hoodShell, FLAME[shape]()) : hoodShell;
  return cut(0.06, base, faceHole);
};
const torsoF = join(0.12, egg(0, 0.42, 0, 0.385, 0.3, 0.3), egg(0, 0.64, 0, 0.27, 0.24, 0.22));
const shell = (f: Sdf, off: number, th: number): Sdf => (x, y, z) => Math.abs(f(x, y, z) - off) - th;
const flat = (f: (x: number, y: number) => number): Sdf => (x, y, z) => Math.max(f(x, y), -z);
/** Uchburchak bandana: tanaga yopishib turadi. */
const scarfTri = (x: number, y: number) => { const a = Math.abs(x); return Math.max((a * 0.36 + (0.38 - y) * 0.3) / 0.47, y - 0.78) - 0.03; };
const arm = (s: 1 | -1): Sdf => join(0.08, pill([s * 0.3, 0.68, 0], [s * 0.32, 0.34, 0.02], 0.1, 0.135), ball(s * 0.32, 0.33, 0.02, 0.14));

const B = {
  head: (sh: Look['shape']) => part('head-' + sh, 'body', 'head', () => skull, [-0.68, -0.62, -0.62], [0.68, 0.64, 0.64], 0.05, () => hood(sh, false)),
  hood: (sh: Look['shape'], fl: boolean) => part(`hood-${sh}-${fl}`, 'accent', 'head', () => hood(sh, fl), [-0.78, -0.64, -0.72], [0.78, fl ? 1.4 : 0.76, 0.66], 0.034),
  torso: part('torso', 'body', 'torso', () => torsoF, [-0.45, 0.06, -0.36], [0.45, 0.94, 0.36], 0.045),
  arm: (s: 1 | -1) => part('arm' + s, 'body', s < 0 ? 'armR' : 'armL', () => arm(s), [s * 0.31 - 0.2, 0.14, -0.18], [s * 0.31 + 0.2, 0.84, 0.2], 0.035),
  leg: (s: 1 | -1) => part('leg' + s, 'body', s < 0 ? 'legR' : 'legL', () => pill([s * 0.18, 0.34, 0], [s * 0.2, 0.13, 0.01], 0.165, 0.16), [s * 0.19 - 0.22, -0.06, -0.21], [s * 0.19 + 0.22, 0.56, 0.21], 0.04),
  boot: (s: 1 | -1) => part('boot' + s, 'accent', s < 0 ? 'legR' : 'legL', () => {
    const b = join(0.08, egg(s * 0.21, 0.1, 0.06, 0.185, 0.12, 0.245), egg(s * 0.205, 0.15, -0.01, 0.175, 0.1, 0.175));
    return cut(0.04, b, (x, y) => y - 0.005);
  }, [s * 0.21 - 0.22, -0.03, -0.24], [s * 0.21 + 0.22, 0.29, 0.35], 0.032)
};
const neckParts: Record<Look['neck'], Part[]> = {
  none: [],
  bandana: [
    part('bandana', 'accent', 'torso', () => join(0.05, ring(0.71, 0.27, 0.235, 0.075, 0.085), both(0.02, shell(torsoF, 0.03, 0.024), flat(scarfTri))), [-0.42, 0.26, -0.36], [0.42, 0.84, 0.4], 0.03),
    part('bandana-star', 'white', 'torso', () => both(0.006, shell(torsoF, 0.055, 0.012), flat(star2(0.0, 0.545, 0.105))), [-0.13, 0.42, 0.1], [0.13, 0.67, 0.42], 0.0115),
    part('tail', 'accent', 'tail', () => {
      const leaf = (y: number, up: number) => sweep([[0, 0, 0], [-0.2, 0.05, -0.03], [-0.4, y, -0.04], [-0.55, up, 0]], (t) => 0.02 + 0.1 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75)), 12, 0.04);
      const f = join(0.05, leaf(-0.22, 0.02), leaf(-0.3, -0.2));
      return (x, y, z) => f(x, y, z * 1.9) / 1.35;
    }, [-0.74, -0.42, -0.2], [0.14, 0.22, 0.2], 0.032)
  ],
  scarf: [
    part('scarf', 'accent', 'torso', () => join(0.04, ring(0.7, 0.3, 0.26, 0.1, 0.1), sweep([[0.2, 0.68, 0.22], [0.26, 0.6, 0.36], [0.24, 0.45, 0.36], [0.22, 0.32, 0.34]], (t) => 0.075 + t * 0.02, 10, 0.03)), [-0.46, 0.18, -0.4], [0.46, 0.86, 0.48], 0.034),
    part('scarf-band', 'white', 'torso', () => both(0.01, grown(sweep([[0.2, 0.68, 0.22], [0.26, 0.6, 0.36], [0.24, 0.45, 0.36], [0.22, 0.32, 0.34]], (t) => 0.075 + t * 0.02, 10, 0.03), 0.01), (x, y) => Math.abs(y - 0.33) - 0.022), [0.08, 0.27, 0.2], [0.38, 0.39, 0.48], 0.02)
  ],
  bow: [
    part('collar', 'dark', 'torso', () => ring(0.7, 0.27, 0.235, 0.05), [-0.36, 0.6, -0.32], [0.36, 0.8, 0.32], 0.03),
    part('bow', 'accent', 'torso', () => { const w = (s: number): Sdf => sweep([[0, 0.62, 0.32], [s * 0.1, 0.65, 0.35], [s * 0.2, 0.62, 0.32]], (t) => 0.035 + t * 0.07, 8, 0.03); return join(0.02, w(1), w(-1)); }, [-0.34, 0.46, 0.18], [0.34, 0.8, 0.48], 0.028),
    part('bow-knot', 'dark', 'torso', () => egg(0, 0.62, 0.35, 0.05, 0.06, 0.05), [-0.08, 0.53, 0.27], [0.08, 0.71, 0.43], 0.022)
  ]
};
const outfitParts: Record<Look['outfit'], Part[]> = {
  none: [],
  tee: [part('tee', 'accent', 'torso', () => both(0.03, grown(torsoF, 0.03), (x, y) => 0.3 - y), [-0.46, 0.22, -0.38], [0.46, 0.86, 0.38], 0.04)],
  hoodie: [
    part('hoodie', 'dark', 'torso', () => join(0.05, both(0.03, grown(torsoF, 0.045), (x, y) => 0.22 - y), ring(0.7, 0.27, 0.24, 0.085)), [-0.5, 0.14, -0.42], [0.5, 0.88, 0.42], 0.04),
    part('hoodie-pocket', 'accent', 'torso', () => both(0.02, shell(torsoF, 0.055, 0.02), flat((x, y) => Math.max(Math.abs(x) - 0.17 + (y - 0.3) * 0.25, Math.abs(y - 0.37) - 0.075))), [-0.26, 0.24, 0.1], [0.26, 0.5, 0.42], 0.026)
  ]
};
const above = (y: number, tilt = 0): Sdf => (x, yy, z) => y - yy + z * tilt;
const cap = both(0.05, grown(hoodShell, 0.06), above(0.3, 0.25));
const hatParts: Record<Look['hat'], Part[]> = {
  none: [],
  cap: [
    part('cap', 'dark', 'head', () => join(0.03, cap, ball(0, 0.75, -0.035, 0.05)), [-0.8, 0.06, -0.76], [0.8, 0.84, 0.72], 0.05),
    part('cap-brim', 'accent', 'head', () => both(0.02, (x, y, z) => Math.abs(y - 0.41 + (z - 0.5) * 0.18 + x * x * 0.28) - 0.03, cut(0.02, egg(0, 0.4, 0.55, 0.47, 0.6, 0.54), grown(hoodShell, 0.03))), [-0.54, 0.12, 0.26], [0.54, 0.56, 1.14], 0.032)
  ],
  hat: [
    part('hat', 'dark', 'head', () => join(0.06, disc3(0.5, 0.6, 0.035), taper(0.5, 0.86, 0.4, 0.34)), [-0.68, 0.4, -0.7], [0.68, 0.96, 0.62], 0.045),
    part('hat-band', 'accent', 'head', () => taper(0.55, 0.63, 0.425, 0.415), [-0.5, 0.48, -0.52], [0.5, 0.7, 0.46], 0.034)
  ],
  beanie: [
    part('beanie', 'accent', 'head', () => grown(cap, 0.01), [-0.8, 0.06, -0.76], [0.8, 0.8, 0.72], 0.05),
    part('beanie-band', 'white', 'head', () => both(0.05, shell(hoodShell, 0.075, 0.05), (x, y, z) => Math.abs(y - 0.3 - z * 0.25) - 0.085), [-0.86, 0, -0.82], [0.86, 0.62, 0.78], 0.042),
    part('beanie-pom', 'white', 'head', () => ball(0, 0.79, -0.04, 0.13), [-0.17, 0.62, -0.21], [0.17, 0.96, 0.13], 0.04)
  ],
  crown: [
    part('crown', 'gold', 'head', () => (x, y, z) => { const a = Math.atan2(x, z + 0.04), top = 0.76 + 0.13 * Math.pow(Math.abs(Math.cos(a * 2.5)), 1.4), r = Math.hypot(x, z + 0.04) - 0.36 - (y - 0.55) * 0.12; return Math.max(Math.abs(r) - 0.03, 0.54 - y, y - top) * 0.8 - 0.012; }, [-0.5, 0.48, -0.54], [0.5, 0.96, 0.46], 0.028),
    part('crown-gem', 'red', 'head', () => join(0, ball(0, 0.66, 0.35, 0.05), ball(0.32, 0.66, 0.1, 0.04), ball(-0.32, 0.66, 0.1, 0.04)), [-0.4, 0.58, 0], [0.4, 0.74, 0.44], 0.024)
  ],
  santa: [
    part('santa', 'red', 'head', () => join(0.1, cap, sweep([[0.02, 0.5, -0.05], [0.2, 1, -0.05], [0.5, 1.08, 0], [0.72, 0.66, 0.06]], (t) => 0.4 * (1 - t) + 0.07, 16, 0.08)), [-0.8, 0.06, -0.76], [0.94, 1.2, 0.72], 0.05),
    part('santa-fur', 'white', 'head', () => both(0.07, shell(hoodShell, 0.08, 0.06), (x, y, z) => Math.abs(y - 0.3 - z * 0.25) - 0.09), [-0.88, 0, -0.84], [0.88, 0.62, 0.8], 0.042),
    part('santa-pom', 'white', 'head', () => ball(0.74, 0.56, 0.07, 0.13), [0.56, 0.38, -0.1], [0.92, 0.74, 0.25], 0.04)
  ],
  doppi: [
    part('doppi', 'black', 'head', () => (x, y, z) => { const a = Math.abs(x), c = Math.abs(z + 0.04), k = Math.pow(Math.pow(a, 3.2) + Math.pow(c, 3.2), 1 / 3.2); return Math.max(k - 0.47 + (y - 0.5) * 0.2, y - 0.75 - (0.45 - k) * 0.12, 0.46 - y) * 0.85 - 0.02; }, [-0.6, 0.4, -0.64], [0.6, 0.88, 0.56], 0.04),
    part('doppi-pat', 'white', 'head', () => { const q: Sdf[] = []; for(let i = 0; i < 4; i++) { const a = i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); for(const o of [-0.2, 0.2]) q.push(egg(s * 0.47 + c * o, 0.62, c * 0.47 - 0.04 - s * o, 0.05 + Math.abs(c) * 0.02, 0.065, 0.05 + Math.abs(s) * 0.02)); } return join(0.02, ...q); }, [-0.6, 0.52, -0.64], [0.6, 0.72, 0.56], 0.027)
  ],
  propeller: [
    part('pcap', 'accent', 'head', () => cap, [-0.8, 0.06, -0.76], [0.8, 0.84, 0.72], 0.05),
    part('pstick', 'steel', 'head', () => pill([0, 0.66, -0.035], [0, 0.84, -0.035], 0.03), [-0.06, 0.6, -0.1], [0.06, 0.9, 0.03], 0.022),
    part('pblade', 'gold', 'free', () => join(0.03, egg(0.17, 0, 0, 0.18, 0.025, 0.07), egg(-0.17, 0, 0, 0.18, 0.025, 0.07), ball(0, 0, 0, 0.045)), [-0.38, -0.07, -0.1], [0.38, 0.07, 0.1], 0.025)
  ]
};
function disc3(y: number, R: number, h: number): Sdf { return (x, yy, z) => { const a = Math.hypot(x, z + 0.04) - R, b = Math.abs(yy - y - Math.max(0, Math.hypot(x, z) - 0.45) * 0.3) - h; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.02; }; }
function taper(y0: number, y1: number, r0: number, r1: number): Sdf { return (x, y, z) => { const t = clamp((y - y0) / (y1 - y0), 0, 1), a = Math.hypot(x, z + 0.04) - r0 - (r1 - r0) * t, b = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.02; }; }

const glassesParts = [
  part('glasses', 'ink', 'head', () => join(0.02, hoop(-0.235, -0.1, 0.585, 0.175, 0.024), hoop(0.235, -0.1, 0.585, 0.175, 0.024), pill([-0.06, -0.08, 0.6], [0.06, -0.08, 0.6], 0.02),
    pill([-0.4, -0.06, 0.58], [-0.62, 0, 0.2], 0.02), pill([0.4, -0.06, 0.58], [0.62, 0, 0.2], 0.02)), [-0.68, -0.32, 0.14], [0.68, 0.12, 0.66], 0.021),
  part('lens', 'glass', 'head', () => join(0, disc(-0.235, -0.1, 0.59, 0.165, 0.008, 0.006), disc(0.235, -0.1, 0.59, 0.165, 0.008, 0.006)), [-0.42, -0.28, 0.56], [0.42, 0.08, 0.62], 0.015)
];
const phoneParts = [
  part('phones-band', 'ink', 'head', () => both(0.02, (x, y, z) => Math.hypot(Math.hypot(x, y - 0.02) - 0.745, (z + 0.03) * 0.7) - 0.045, (x, y) => -y - 0.02), [-0.84, -0.06, -0.14], [0.84, 0.84, 0.1], 0.036),
  part('phones-cup', 'dark', 'head', () => join(0, egg(-0.72, -0.05, -0.02, 0.1, 0.2, 0.19), egg(0.72, -0.05, -0.02, 0.1, 0.2, 0.19)), [-0.86, -0.29, -0.25], [0.86, 0.19, 0.21], 0.036),
  part('phones-pad', 'white', 'head', () => join(0, egg(-0.8, -0.05, -0.02, 0.04, 0.11, 0.1), egg(0.8, -0.05, -0.02, 0.04, 0.11, 0.1)), [-0.86, -0.2, -0.16], [0.86, 0.1, 0.12], 0.028)
];
const extraParts: Partial<Record<Look['extra'], Part[]>> = {
  flower: [
    part('petals', 'pink', 'head', () => join(0.02, ...[0, 1, 2, 3, 4].map((i) => ball(-0.42 + Math.cos(i * 1.257) * 0.09, 0.36 + Math.sin(i * 1.257) * 0.09, 0.4, 0.062))), [-0.6, 0.18, 0.32], [-0.24, 0.54, 0.48], 0.026),
    part('petal-mid', 'gold', 'head', () => ball(-0.42, 0.36, 0.45, 0.055), [-0.49, 0.29, 0.38], [-0.35, 0.43, 0.52], 0.022)
  ],
  lantern: [
    part('lan', 'gold', 'armL', () => egg(0.34, 0.02, 0.1, 0.1, 0.13, 0.1), [0.22, -0.13, -0.02], [0.46, 0.17, 0.22], 0.03),
    part('lan-cap', 'dark', 'armL', () => join(0, disc4(0.34, 0.15, 0.1, 0.07, 0.02), disc4(0.34, -0.11, 0.1, 0.07, 0.02), pill([0.34, 0.15, 0.1], [0.31, 0.3, 0.05], 0.012)), [0.24, -0.16, 0], [0.44, 0.34, 0.2], 0.02)
  ],
  tulips: [
    part('tul-l', 'green', 'armL', () => join(0, pill([0.3, 0.3, 0.12], [0.36, 0.6, 0.18], 0.016), pill([0.3, 0.3, 0.12], [0.24, 0.6, 0.2], 0.016)), [0.18, 0.26, 0.06], [0.42, 0.64, 0.26], 0.02),
    part('tul-f', 'red', 'armL', () => join(0, tulip(0.36, 0.66, 0.18), tulip(0.24, 0.66, 0.2)), [0.12, 0.54, 0.08], [0.48, 0.8, 0.3], 0.022)
  ]
};
function disc4(cx: number, cy: number, cz: number, R: number, h: number): Sdf { return (x, y, z) => Math.max(Math.hypot(x - cx, z - cz) - R, Math.abs(y - cy) - h) - 0.008; }
function tulip(x: number, y: number, z: number): Sdf { return join(0.02, egg(x, y, z, 0.055, 0.065, 0.055), egg(x - 0.03, y + 0.05, z, 0.022, 0.05, 0.025), egg(x + 0.03, y + 0.05, z, 0.022, 0.05, 0.025), egg(x, y + 0.05, z + 0.025, 0.022, 0.05, 0.022)); }

// ---- qo'ldagi va atrofdagi narsalar: o'z markazi (0,0,0) atrofida, joyi `propPlace` da
const S = (id: string, paint: Paint, f: () => Sdf, r: number, cell: number): Part => part('p-' + id, paint, 'free', f, [-r, -r, -r], [r, r, r], cell);
const zig = (a: [number, number][][], r: number) => () => strokes(a, r);
const curve = (f: (t: number) => [number, number], n = 14): [number, number][] => Array.from({length: n + 1}, (_, i) => f(i / n));
const PROP: Record<string, Part[]> = {
  heart: [S('heart', 'red', () => extrude(heart2(0, 0, 0.3), 0, 0.1, 0.075), 0.36, 0.035)],
  spark: [S('spark', 'gold', () => pill([0, -0.09, 0], [0, 0.09, 0], 0.03, 0.045), 0.16, 0.026)],
  twinkle: [S('twinkle', 'gold', () => extrude(star2(0, 0, 0.13), 0, 0.03, 0.012), 0.15, 0.016)],
  snow: [S('snow', 'white', () => ball(0, 0, 0, 0.04), 0.06, 0.022)],
  zz: [S('zz', 'accent', zig([[[-0.08, 0.09], [0.08, 0.09], [-0.08, -0.09], [0.08, -0.09]]], 0.028), 0.14, 0.02)],
  note: [S('note', 'dark', () => join(0.02, egg(-0.12, -0.14, 0, 0.075, 0.058, 0.05), egg(0.12, -0.1, 0, 0.075, 0.058, 0.05), strokes([[[-0.055, -0.13], [-0.055, 0.14], [0.185, 0.18], [0.185, -0.09]]], 0.024), strokes([[[-0.055, 0.12], [0.185, 0.16]]], 0.04)), 0.27, 0.026)],
  ask: [S('ask', 'accent', () => join(0.02, strokes([curve((t) => [Math.sin(-1.5 + t * 4.4) * 0.12, 0.1 + Math.cos(-1.5 + t * 4.4) * 0.12]).concat([[0, -0.02], [0, -0.09]])], 0.042), ball(0, -0.21, 0, 0.052)), 0.3, 0.028)],
  bang: [S('bang', 'gold', () => join(0, pill([0, 0.2, 0], [0, -0.06, 0], 0.065, 0.04), ball(0, -0.2, 0, 0.055)), 0.3, 0.028)],
  check: [S('check', 'green', () => disc(0, 0, 0, 0.22, 0.05, 0.04), 0.26, 0.03), S('check-v', 'white', () => strokes([[[-0.1, 0], [-0.03, -0.08], [0.11, 0.08]]], 0.03, 0.05), 0.17, 0.02)],
  bubble: [S('bubble', 'white', () => join(0, box(0, 0.05, 0, 0.25, 0.15, 0.07, 0.065), ball(-0.2, -0.16, 0, 0.05), ball(-0.27, -0.25, 0, 0.032)), 0.34, 0.032),
    S('bubble-dots', 'accent', () => join(0, ball(-0.11, 0.05, 0.07, 0.032), ball(0, 0.05, 0.07, 0.032), ball(0.11, 0.05, 0.07, 0.032)), 0.17, 0.02)],
  clock: [S('clock', 'accent', () => hoop(0, 0, 0, 0.19, 0.036), 0.26, 0.026), S('clock-face', 'white', () => disc(0, 0, 0, 0.18, 0.025, 0.015), 0.22, 0.026)],
  hand: [S('hand', 'ink', () => pill([0, 0, 0.035], [0, 0.11, 0.035], 0.015), 0.14, 0.014)],
  cloud: [S('cloud', 'white', () => join(0.05, ball(-0.17, -0.03, 0, 0.11), ball(0, 0.05, 0, 0.16), ball(0.17, -0.02, 0, 0.12), box(0, -0.07, 0, 0.2, 0.07, 0.09, 0.065)), 0.33, 0.034)],
  up: [S('up', 'accent', () => strokes([[[0, -0.1], [0, 0.1]], [[-0.075, 0.03], [0, 0.11], [0.075, 0.03]]], 0.027), 0.16, 0.02)],
  wifi: [S('wifi', 'ink', () => join(0, ball(0, -0.15, 0, 0.042), ...[0.13, 0.25].map((R) => strokes([curve((t) => [Math.sin(-0.8 + t * 1.6) * R, -0.15 + Math.cos(-0.8 + t * 1.6) * R])], 0.03))), 0.27, 0.027),
    S('wifi-x', 'red', () => strokes([[[-0.17, 0.15], [0.17, -0.17]]], 0.032, 0.04), 0.24, 0.024)],
  anger: [S('anger', 'red', () => join(0, ...[0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), r = (x: number, y: number): [number, number] => [x * c - y * s, x * s + y * c]; return strokes([curve((t) => r(0.04 + Math.pow(1 - t, 2) * 0.12, 0.04 + t * t * 0.12), 6)], 0.024); })), 0.24, 0.024)],
  tear: [S('tear', 'sky', () => join(0.03, ball(0, -0.03, 0, 0.055), pill([0, 0, 0], [0, 0.08, 0], 0.035, 0.008)), 0.12, 0.018)],
  trophy: [S('trophy', 'gold', () => join(0.02, (x, y, z) => Math.max(Math.hypot(x, z) - 0.13 - (y - 0.05) * 0.2, Math.abs(y - 0.08) - 0.13) - 0.015, pill([0, -0.05, 0], [0, -0.17, 0], 0.03), box(0, -0.2, 0, 0.1, 0.035, 0.08, 0.02), hoop(-0.16, 0.09, 0, 0.065, 0.018), hoop(0.16, 0.09, 0, 0.065, 0.018)), 0.28, 0.027)],
  laptop: [S('lap', 'steel', () => join(0, box(0, 0, 0.02, 0.27, 0.018, 0.17, 0.016), (x, y, z) => { const a = 0.3, yy = y * Math.cos(a) - (z - 0.18) * Math.sin(a), zz = y * Math.sin(a) + (z - 0.18) * Math.cos(a); return box(0, 0.17, 0, 0.27, 0.17, 0.016, 0.015)(x, yy, zz); }), 0.42, 0.034),
    S('lap-star', 'accent', () => { const e = extrude(star2(0, 0.17, 0.075), 0.02, 0.012, 0.004), a = 0.3; return (x, y, z) => e(x, y * Math.cos(a) - (z - 0.18) * Math.sin(a), y * Math.sin(a) + (z - 0.18) * Math.cos(a)); }, 0.3, 0.018)],
  broom: [S('broom', 'wood', () => pill([0, 0.42, 0], [0, -0.3, 0], 0.024), 0.46, 0.03),
    S('broom-s', 'gold', () => (x, y, z) => { const t = clamp((-0.24 - y) / 0.26, 0, 1); return Math.max(Math.hypot(x, z * 1.5) - 0.06 - t * 0.11, Math.abs(y + 0.37) - 0.13) * 0.8 - 0.015; }, 0.54, 0.036),
    S('broom-b', 'accent', () => egg(0, -0.25, 0, 0.075, 0.035, 0.06), 0.3, 0.03)],
  pencil: [S('pencil', 'gold', () => pill([0, 0.22, 0], [0, -0.14, 0], 0.036), 0.28, 0.026), S('pencil-t', 'wood', () => pill([0, -0.15, 0], [0, -0.23, 0], 0.034, 0.008), 0.27, 0.02), S('pencil-e', 'pink', () => pill([0, 0.23, 0], [0, 0.26, 0], 0.038), 0.31, 0.024)],
  glass: [S('mag', 'accent', () => hoop(0, 0.2, 0, 0.14, 0.03), 0.38, 0.028), S('mag-h', 'wood', () => pill([0, 0.04, 0], [0, -0.14, 0], 0.032), 0.2, 0.024), S('mag-l', 'glass', () => disc(0, 0.2, 0, 0.13, 0.01, 0.008), 0.35, 0.018)]
};
const planeMesh = (): Mesh => {
  const T: V3 = [0, 0, 0.34], L: V3 = [-0.24, 0.06, -0.2], R: V3 = [0.24, 0.06, -0.2], c1: V3 = [-0.045, 0.05, -0.2], c2: V3 = [0.045, 0.05, -0.2], K: V3 = [0, -0.1, -0.18];
  const tri = [[T, L, c1], [T, c2, R], [T, c1, K], [T, K, c2]], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for(const s of [1, -1]) for(const [a, b, c] of tri) {
    const u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c[i] - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) * s;
    const i = pos.length / 3;
    for(const p of [a, b, c]) { pos.push(...p); nor.push(...n.map((q) => q / l)); }
    idx.push(...(s > 0 ? [i, i + 1, i + 2] : [i, i + 2, i + 1]));
  }
  return {pos: new Float32Array(pos), nor: new Float32Array(nor), ao: new Float32Array(pos.length / 3).fill(1), idx: new Uint16Array(idx)};
};

// ---------------------------------------------------------------- yuz
export type Face = {eyes: string; mouth: string; brows: string; cheeks: boolean; lid: boolean; lx: number; ly: number; shut: number; vol: number};
const FEXT = 0.62;                                                             // yuz rasmi bosh markazidan shu masofagacha
const EYE: Record<Look['eyes'], [number, number]> = {round: [0.105, 0.115], oval: [0.098, 0.138], big: [0.122, 0.155], calm: [0.092, 0.1]};
function drawFace(g: CanvasRenderingContext2D, N: number, l: Look, f: Face) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, N, N);
  const s = N / (2 * FEXT);
  g.setTransform(s, 0, 0, -s, N / 2, N / 2);                                    // y yuqoriga
  g.lineCap = g.lineJoin = 'round';
  const line = (w: number, c: string, d: () => void) => { g.beginPath(); d(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  // to'q tanada ko'z va chiziqlar och rangda, aks holda yuz ko'rinmay qoladi
  const [lr, lg, lb] = lin(l.body), dim = lr * 0.21 + lg * 0.72 + lb * 0.07 < 0.12;
  const ex = 0.235, ey = -0.1, eye = dim ? '#E9F4FF' : l.eyeColor, ink = dim ? '#E9F4FF' : mix(l.eyeColor, '#101828', 0.35);
  // yonoq
  const chk = f.cheeks || l.extra === 'blush' ? 0.75 : 0.42;
  for(const k of [-1, 1]) {
    const cx = k * 0.41, cy = -0.25, gr = g.createRadialGradient(cx, cy, 0, cx, cy, 0.1);
    gr.addColorStop(0, `rgba(255,120,150,${chk})`); gr.addColorStop(0.55, `rgba(255,120,150,${chk * 0.7})`); gr.addColorStop(1, 'rgba(255,120,150,0)');
    g.save(); g.translate(0, cy * 0.3); g.scale(1, 0.7); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 0.1, 0, 7); g.fill(); g.restore();
  }
  // peshonadagi belgi
  if(l.mark !== 'none') {
    g.fillStyle = l.accent;
    const y = 0.215, r = 0.085;
    g.beginPath();
    if(l.mark === 'star') { g.moveTo(0, y + r); for(const [a, b] of [[r, 0], [0, -r], [-r, 0], [0, r]]) g.quadraticCurveTo(a ? a * 0.16 : (b < 0 ? 0.0136 : -0.0136), y + (b ? b * 0.16 : (a > 0 ? 0.0136 : -0.0136)), a, y + b); }
    if(l.mark === 'heart') { g.moveTo(0, y - 0.06); g.bezierCurveTo(-0.13, y + 0.02, -0.05, y + 0.1, 0, y + 0.035); g.bezierCurveTo(0.05, y + 0.1, 0.13, y + 0.02, 0, y - 0.06); }
    if(l.mark === 'moon') { g.arc(0, y, 0.07, 0.9, 5.4); g.arc(0.035, y + 0.005, 0.055, 5.1, 1.2, true); }
    g.fill();
  }
  const open = f.eyes === 'open' || f.eyes === 'big';
  const h = 1 - f.shut;
  for(const k of [-1, 1]) {
    const x = k * ex, y = ey;
    if(open && h > 0.12) {
      const [a0, b0] = EYE[l.eyes], q = f.eyes === 'big' ? 1.14 : 1, a = a0 * q, b = b0 * q;
      const px = x + f.lx * 0.035, py = y + f.ly * 0.028;
      g.save();
      g.translate(px, py); g.scale(1, h);
      const gr = g.createLinearGradient(0, b, 0, -b);
      gr.addColorStop(0, ink); gr.addColorStop(0.5, eye); gr.addColorStop(1, mix(eye, l.accent, 0.62));
      g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 7); g.fillStyle = gr; g.fill(); g.clip();
      const gl = g.createRadialGradient(0, -b * 0.75, 0, 0, -b * 0.75, a * 1.1);           // pastdan rangli nur
      gl.addColorStop(0, rgba(mix(l.accent, '#FFFFFF', 0.25), 0.8)); gl.addColorStop(1, rgba(l.accent, 0));
      g.fillStyle = gl; g.fillRect(-a, -b, 2 * a, 2 * b);
      g.fillStyle = '#fff';
      if(!dim) { g.beginPath(); g.ellipse(a * 0.32 - f.lx * 0.012, b * 0.42 - f.ly * 0.01, a * 0.36, b * 0.3, 0.3, 0, 7); g.fill();
      g.globalAlpha = 0.85; g.beginPath(); g.arc(-a * 0.38, -b * 0.34, a * 0.15, 0, 7); g.fill(); }
      if(f.lid) { g.globalAlpha = 1; g.fillStyle = l.body; g.beginPath(); g.moveTo(-a * 1.1, -b * 0.1); g.quadraticCurveTo(0, b * 0.45, a * 1.1, -b * 0.1); g.lineTo(a * 1.1, b * 1.1); g.lineTo(-a * 1.1, b * 1.1); g.fill(); }
      g.restore();
      if(f.lid) line(0.026, ink, () => { g.moveTo(px - a * 1.08, py - b * 0.1 * h); g.quadraticCurveTo(px, py + b * 0.45 * h, px + a * 1.08, py - b * 0.1 * h); });
    } else if(f.eyes === 'arc') line(0.038, ink, () => { g.moveTo(x - 0.09, y - 0.03); g.quadraticCurveTo(x, y + 0.11, x + 0.09, y - 0.03); });
    else if(f.eyes === 'heart') { g.fillStyle = '#F2435A'; g.beginPath(); g.moveTo(x, y - 0.11); g.bezierCurveTo(x - 0.23, y + 0.02, x - 0.09, y + 0.17, x, y + 0.06); g.bezierCurveTo(x + 0.09, y + 0.17, x + 0.23, y + 0.02, x, y - 0.11); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - 0.055, y + 0.045, 0.022, 0.03, -0.5, 0, 7); g.fill(); }
    else if(f.eyes === 'spiral') line(0.022, ink, () => { for(let i = 0; i <= 40; i++) { const t = i / 40, r = 0.012 + t * 0.09, a = t * 13; g.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r); } });
    else line(0.034, ink, () => { g.moveTo(x - 0.085, y); g.quadraticCurveTo(x, y - 0.065, x + 0.085, y); });   // yumuq
  }
  // qosh
  const br = (k: number, a: number, m: number, b: number) => line(0.026, ink, () => { g.moveTo(k * 0.14, a); g.quadraticCurveTo(k * 0.235, m, k * 0.33, b); });
  if(f.brows === 'up') { br(-1, 0.115, 0.17, 0.115); br(1, 0.115, 0.17, 0.115); }
  if(f.brows === 'sad') { br(-1, 0.13, 0.12, 0.06); br(1, 0.13, 0.12, 0.06); }
  if(f.brows === 'angry') { br(-1, 0.03, 0.08, 0.125); br(1, 0.03, 0.08, 0.125); }
  if(f.brows === 'one') { br(-1, 0.075, 0.1, 0.075); br(1, 0.12, 0.185, 0.13); }
  // og'iz
  const my = -0.285, mm = l.mimic === 'soft' ? 0.85 : l.mimic === 'strong' ? 1.2 : 1;
  g.save(); g.translate(0, my); g.scale(mm, mm);
  const mouth = (w: number, d: number, top: number) => {
    g.beginPath(); g.moveTo(-w, top); g.quadraticCurveTo(0, top - 0.025, w, top); g.bezierCurveTo(w, top - d * 0.9, w * 0.55, top - d, 0, top - d); g.bezierCurveTo(-w * 0.55, top - d, -w, top - d * 0.9, -w, top);
    g.lineJoin = 'round'; g.lineWidth = 0.02; g.strokeStyle = g.fillStyle = '#4A1526'; g.fill(); g.stroke(); g.save(); g.clip();
    g.fillStyle = '#FF7A4D'; g.beginPath(); g.ellipse(0, top - d * 1.02, w * 0.72, d * 0.5, 0, 0, 7); g.fill(); g.restore();
  };
  if(f.vol > 0) mouth(0.06 + f.vol * 0.025, 0.05 + f.vol * 0.11, 0.045);
  else switch(f.mouth) {
    case 'grin': mouth(0.098, 0.135, 0.05); break;
    case 'smile': line(0.028, ink, () => { g.moveTo(-0.075, 0.02); g.quadraticCurveTo(0, -0.07, 0.075, 0.02); }); break;
    case 'small': line(0.026, ink, () => { g.moveTo(-0.04, 0.008); g.quadraticCurveTo(0, -0.03, 0.04, 0.008); }); break;
    case 'o': g.fillStyle = '#4A1526'; g.beginPath(); g.ellipse(0, -0.01, 0.042, 0.055, 0, 0, 7); g.fill(); g.fillStyle = '#FF7A4D'; g.beginPath(); g.ellipse(0, -0.04, 0.026, 0.018, 0, 0, 7); g.fill(); break;
    case 'flat': line(0.026, ink, () => { g.moveTo(-0.045, -0.005); g.lineTo(0.045, -0.005); }); break;
    case 'frown': line(0.028, ink, () => { g.moveTo(-0.07, -0.045); g.quadraticCurveTo(0, 0.04, 0.07, -0.045); }); break;
    case 'wavy': line(0.026, ink, () => { g.moveTo(-0.08, -0.01); g.bezierCurveTo(-0.04, 0.05, -0.03, -0.06, 0, -0.01); g.bezierCurveTo(0.03, 0.05, 0.04, -0.06, 0.08, -0.01); }); break;
    case 'side': line(0.026, ink, () => { g.moveTo(-0.01, -0.02); g.quadraticCurveTo(0.05, -0.03, 0.085, 0.015); }); break;
  }
  g.restore();
}
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const rgba = (h: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`;

// ---------------------------------------------------------------- WebGL
const VS = `attribute vec3 aP,aN;attribute float aO;uniform mat4 uVP,uM;varying vec3 vP,vN,vW;varying float vO;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vP=aP;vN=mat3(uM)*aN;vO=aO;gl_Position=uVP*w;}`;
const FS = `precision highp float;varying vec3 vP,vN,vW;varying float vO;
uniform vec3 uC,uT,uEye;uniform vec4 uOcc;uniform float uG,uA,uFace,uGlow;uniform sampler2D uTex;
float soft(vec3 r,vec3 d,float a,float b){return smoothstep(a,b,dot(r,d));}
void main(){
  vec3 n=normalize(vN),v=normalize(uEye-vW);vec3 c=uC;float g=uG,ink=0.;
  if(uFace>.5&&vP.z>0.){vec4 t=texture2D(uTex,vP.xy/${(2 * FEXT).toFixed(2)}+.5);if(t.a>.003){vec3 k=pow(t.rgb/t.a,vec3(2.2));c=mix(c,k,t.a);ink=t.a;}}
  float nv=max(dot(n,v),0.);
  vec3 L=normalize(vec3(-.45,.8,.75)),F=normalize(vec3(.8,.15,.5));
  float ao=vO;
  if(uOcc.w>0.){vec3 d=uOcc.xyz-vW;float q=length(d);ao*=1.-clamp(dot(n,d/q)*.6+.45,0.,1.)*min(1.,pow(uOcc.w/q,2.))*.62;}
  ao*=mix(.72,1.,smoothstep(-.02,.42,vW.y+max(n.y,0.)*.4));
  float k=smoothstep(-.45,1.05,dot(n,L));
  // soya kulrang emas: rangning o'zi to'yinib quyuqlashadi, oq tanada esa bezak rangidan yengil tus oladi
  float lum=dot(uC,vec3(.3,.59,.11));
  vec3 sh=mix(c*c*.42+c*.16,mix(vec3(.60,.66,.80),uT*.4+vec3(.46,.50,.58),.45)*c,smoothstep(.45,.9,lum));
  vec3 col=mix(sh,c*1.02,k*mix(.55,1.,ao));
  col*=mix(.6,1.,ao);
  col+=c*vec3(1.,.95,.88)*max(dot(n,F),0.)*.07;
  float rim=pow(1.-nv,3.);
  col+=mix(c,vec3(1.),.35)*rim*max(n.y*.5+.5,0.)*.28*(1.-smoothstep(.6,.95,lum));
  col*=1.-pow(1.-nv,2.2)*.34*smoothstep(.45,.9,lum);
  vec3 r=reflect(-v,n);
  float s=soft(r,L,.86,.965)*.34+soft(r,normalize(vec3(-.45,.75,.95)),.975,.992)*.4+soft(r,F,.93,.99)*.1;
  col+=vec3(s)*g*(1.-ink*.75)*(.35+.65*ao);
  col=mix(col,c*1.15,uGlow);
  gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(1./2.2))*uA,uA);
}`;
const SVS = 'attribute vec3 aP;uniform mat4 uVP;uniform vec4 uS;varying vec2 vQ;void main(){vQ=aP.xy;gl_Position=uVP*vec4(uS.x+aP.x*uS.z,.0,uS.y+aP.y*uS.w,1.);}';
const SFS = 'precision mediump float;varying vec2 vQ;uniform vec4 uK;void main(){float d=1.-smoothstep(.1,1.,length(vQ));float a=d*d*uK.a;gl_FragColor=vec4(uK.rgb*a,a);}';

type Buf = {p: WebGLBuffer; n: WebGLBuffer; o: WebGLBuffer; i: WebGLBuffer; c: number};
type Prog = {p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>};
const meshes = new Map<string, Mesh>();                                        // to'rlar kontekst yo'qolsa ham saqlanadi
class Gl {
  cv = document.createElement('canvas');
  g: WebGLRenderingContext;
  lost = false;
  private main: Prog; private shadow: Prog;
  private bufs = new Map<string, Buf>();
  private quad: WebGLBuffer;
  private faces = new Map<string, WebGLTexture>();
  private fc = document.createElement('canvas');
  constructor() {
    const o = {alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power'} as WebGLContextAttributes;
    const g = this.cv.getContext('webgl', o) as WebGLRenderingContext;
    if(!g) throw new Error('webgl');
    this.g = g;
    this.cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.main = this.prog(VS, FS, ['uVP', 'uM', 'uC', 'uT', 'uEye', 'uOcc', 'uG', 'uA', 'uFace', 'uGlow', 'uTex']);
    this.shadow = this.prog(SVS, SFS, ['uVP', 'uS', 'uK']);
    this.quad = this.buf(g.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]));
    g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  private prog(v: string, f: string, names: string[]): Prog {
    const g = this.g, p = g.createProgram()!;
    [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]].forEach(([t, src]) => { const s = g.createShader(t as number)!; g.shaderSource(s, src as string); g.compileShader(s); g.attachShader(p, s); });
    ['aP', 'aN', 'aO'].forEach((n, i) => g.bindAttribLocation(p, i, n));
    g.linkProgram(p);
    if(!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('shader: ' + g.getProgramInfoLog(p));
    return {p, u: Object.fromEntries(names.map((n) => [n, g.getUniformLocation(p, n)]))};
  }
  private buf(t: number, d: Float32Array<any> | Uint16Array<any>) { const b = this.g.createBuffer()!; this.g.bindBuffer(t, b); this.g.bufferData(t, d, this.g.STATIC_DRAW); return b; }
  private mesh(p: Part): Buf {
    let b = this.bufs.get(p.id);
    if(b) return b;
    let m = meshes.get(p.id);
    if(!m) { if(p.id === 'p-plane') m = planeMesh(); else { const s = p.f(); m = meshSdf(s.f, s.lo, s.hi, s.cell, s.shade); } meshes.set(p.id, m); }
    const g = this.g;
    b = {p: this.buf(g.ARRAY_BUFFER, m.pos), n: this.buf(g.ARRAY_BUFFER, m.nor), o: this.buf(g.ARRAY_BUFFER, m.ao), i: this.buf(g.ELEMENT_ARRAY_BUFFER, m.idx), c: m.idx.length};
    this.bufs.set(p.id, b);
    return b;
  }
  /** Kerakli shakllarni oldindan yasaydi, lekin bir kadrda `ms` dan ko'p vaqt olmaydi (telefon qotmaydi). Hammasi tayyormi? */
  prep(parts: Part[], ms: number): boolean {
    const t = performance.now();
    for(const p of parts) { if(this.bufs.has(p.id)) continue; if(performance.now() - t >= ms) return false; this.mesh(p); }
    return true;
  }
  private face(l: Look, f: Face, px: number): WebGLTexture {
    const N = px > 420 ? 1024 : px > 200 ? 512 : 256, g = this.g;
    const key = [N, l.body, l.accent, l.eyeColor, l.eyes, l.mark, l.mimic, l.extra === 'blush', f.eyes, f.mouth, f.brows, f.cheeks, f.lid, f.lx, f.ly, f.shut, f.vol].join();
    const hit = this.faces.get(key);
    if(hit) { this.faces.delete(key); this.faces.set(key, hit); return hit; }   // eng oxirgi ishlatilgani oxirida
    if(this.fc.width !== N) this.fc.width = this.fc.height = N;
    drawFace(this.fc.getContext('2d')!, N, l, f);
    const t = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 1); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.fc);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.faces.set(key, t);
    if(this.faces.size > 24) { const [k, old] = this.faces.entries().next().value!; g.deleteTexture(old); this.faces.delete(k); }
    return t;
  }
  draw(w: number, h: number, items: Item[], o: {vp: M4; eye: V3; look: Look; face: Face; occ: [V3, number]; shadow: [number, number, number]; night: boolean}) {
    const g = this.g, cv = this.cv;
    if(cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    g.viewport(0, cv.height - h, w, h);
    g.enable(g.SCISSOR_TEST); g.scissor(0, cv.height - h, w, h);
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const acc = lin(o.look.accent);
    // yerdagi soya
    const [sx, sz, sa] = o.shadow;
    if(sa > 0) {
      g.useProgram(this.shadow.p); g.disable(g.CULL_FACE); g.depthMask(false);
      g.uniformMatrix4fv(this.shadow.u.uVP, false, o.vp);
      g.uniform4f(this.shadow.u.uS, sx, sz, 0.66 * (0.7 + sa * 0.3), 0.42 * (0.7 + sa * 0.3));
      g.uniform4f(this.shadow.u.uK, ...(o.night ? [0, 0, 0] : [acc[0] * 0.25 + 0.03, acc[1] * 0.25 + 0.06, acc[2] * 0.25 + 0.12]) as V3, (o.night ? 0.6 : 0.42) * sa);
      g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      g.enable(g.CULL_FACE); g.depthMask(true);
    }
    const {u} = this.main;
    const tex = this.face(o.look, o.face, w);
    g.useProgram(this.main.p);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(u.uTex, 0);
    g.uniformMatrix4fv(u.uVP, false, o.vp); g.uniform3fv(u.uEye, o.eye); g.uniform3fv(u.uT, acc);
    [0, 1, 2].forEach((i) => g.enableVertexAttribArray(i));
    const body = lin(o.look.body);
    for(const it of [...items].sort((a, b) => +(a.part.paint === 'glass') - +(b.part.paint === 'glass'))) {
      const b = this.mesh(it.part), p = it.part.paint;
      const c = p === 'body' ? body : p === 'accent' ? acc : p === 'dark' ? darker(acc) : lin(FIXED[p]!);
      g.uniformMatrix4fv(u.uM, false, it.m); g.uniform3fv(u.uC, c);
      g.uniform1f(u.uG, GLOSS[p] ?? 0.8); g.uniform1f(u.uA, (p === 'glass' ? 0.3 : 1) * (it.alpha ?? 1));
      g.uniform1f(u.uFace, it.part.id.startsWith('head-') ? 1 : 0);
      g.uniform1f(u.uGlow, it.glow ?? 0);
      g.uniform4f(u.uOcc, ...o.occ[0], it.part.at === 'head' || it.part.at === 'free' ? 0 : o.occ[1]);
      for(const [i, bb, n] of [[0, b.p, 3], [1, b.n, 3], [2, b.o, 1]] as [number, WebGLBuffer, number][]) { g.bindBuffer(g.ARRAY_BUFFER, bb); g.vertexAttribPointer(i, n, g.FLOAT, false, 0, 0); }
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b.i);
      if((it.alpha ?? 1) < 1) g.depthMask(false);
      g.drawElements(g.TRIANGLES, b.c, g.UNSIGNED_SHORT, 0);
      g.depthMask(true);
    }
  }
}
type Item = {part: Part; m: M4; alpha?: number; glow?: number};

let gl: Gl | null = null, failed = false, lostN = 0;
/** 3D ishlay oladimi (WebGL bor va shader yig'ildi). Bir marta tekshiriladi. */
export function ready3d(): boolean {
  if(gl && gl.lost) { gl = null; if(++lostN > 3) failed = true; }              // telefon xotirasi yetmay kontekst o'chsa, qaytadan ochamiz
  if(gl) return true;
  if(failed || typeof document === 'undefined') return false;
  try { gl = new Gl(); return true; } catch(e) { failed = true; console.warn('[tozachi] 3D ochilmadi, oddiy rasm ishlaydi', e); return false; }
}

// ---------------------------------------------------------------- kamera
/** Rasm maydoni: Tozachi enidan 1.9 barobar keng va 1.95 baland, sakrash va narsalar uchun joy qoladi. 1 birlik = 0.5 × en. */
export const FRAME = {w: 1.9, h: 1.95, unit: 0.5, ground: 0.24};
const DIST = 8.5, TILT = 0.13;
const camera = (() => {
  const halfW = FRAME.w / FRAME.unit / 2, halfH = FRAME.h / FRAME.unit / 2, midY = halfH - FRAME.ground / FRAME.unit;
  const eye: V3 = [0, midY + Math.sin(TILT) * DIST, Math.cos(TILT) * DIST];
  const n = 2, f = 20, P = new Float32Array(16);
  P[0] = DIST / halfW; P[5] = DIST / halfH; P[10] = -(f + n) / (f - n); P[11] = -1; P[14] = -2 * f * n / (f - n);
  const view = bone(ident(), [0, 0, -DIST], [TILT, 0, 0], 1, [0, midY, 0]);
  return {vp: mul(P, view), eye};
})();

// ---------------------------------------------------------------- jonli model
export type Input = {look: Look; motion: Motion; prop: Prop; eyes: string; mouth: string; brows: string; cheeks: boolean; lid: boolean; micro: Micro | ''; sleep: boolean};
const Q = (v: number, n: number) => Math.round(v * n) / n;
export class Model {
  cv = document.createElement('canvas');
  input: Input;
  amp = 1; speed = 1; still = false; lite = false;
  /** Qaysi tomonga qarab turadi: 1 — o'ngga, −1 — chapga. */
  facing: 1 | -1 = 1;
  gx = 0; gy = 0; vol = 0;
  /** Shakllar hali yasalyapti (birinchi soniyada). */
  wait = false;
  private lx = 0; private ly = 0;
  private sp = new Springs();
  private clock = Math.random() * 10;
  private since = 0; private microAt = 0;
  private propA = 0; private propNow: Prop = 'none';
  private shut = 0; private blinkAt = -1; private twice = false;
  private eyesNow = 'open';
  private last = 0; private key = '';
  constructor(i: Input) { this.input = i; this.eyesNow = i.eyes; this.cv.className = 'tzc-gl'; }
  set(i: Input, restart = false) {
    if(i.motion !== this.input.motion || restart) this.since = 0;
    if(i.micro !== this.input.micro) this.microAt = 0;
    this.input = i;
  }
  refresh() { this.key = ''; }
  blink(twice = false) { this.blinkAt = 0; this.twice = twice; }
  get busy() { return this.input.motion !== 'idle' || !!this.input.micro || this.blinkAt >= 0; }

  /** Bitta kadr. `t` — ms (performance.now). `css` — Tozachi eni (px). Qaytaradi: chizildimi. */
  frame(t: number, css: number, night: boolean, dprMax = 3, budget = 1e9): boolean {
    if(!ready3d()) return false;
    const dt = Math.min(0.06, this.last ? (t - this.last) / 1000 : 0.016) * this.speed;
    this.last = t;
    const i = this.input, dpr = Math.min(dprMax, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(css * FRAME.w * dpr)), h = Math.max(2, Math.round(css * FRAME.h * dpr));
    if(this.still) {
      const k = [JSON.stringify(i), w, night, this.facing].join();
      if(k === this.key) return false;
      this.key = k;
      this.since = STILL_AT[i.motion] ?? 0.5; this.clock = 0.9; this.eyesNow = i.eyes; this.shut = 0; this.propNow = i.prop; this.propA = 1; this.lx = this.ly = 0;
      this.sp.snap(poseFor(i.motion, this.since, this.amp, this.clock, i.micro));
    } else {
      this.key = '';
      this.clock += dt; this.since += dt; this.microAt += dt;
      const p = poseFor(i.motion, i.motion === 'idle' ? this.microAt : this.since, this.amp, this.clock, i.micro);
      const e = 1 - Math.exp(-dt * 9);
      this.lx += (this.gx - this.lx) * e; this.ly += (this.gy - this.ly) * e;
      if(i.motion !== 'walk' && i.motion !== 'spin') { p.hy += this.lx * 0.42 * this.facing; p.hp += this.ly * 0.22; p.yaw += this.lx * 0.12 * this.facing; }
      this.sp.step(p, dt, i.motion === 'type' || i.motion === 'tremble' ? 700 : 260, i.motion === 'type' || i.motion === 'tremble' ? 40 : 22);
      // ko'z almashishi ham ko'z qisish orqali: bir ifodadan ikkinchisiga sakramaydi
      let goal = 0;
      if(this.blinkAt >= 0) { this.blinkAt += dt; const u = this.blinkAt; goal = u < 0.09 || (this.twice && u > 0.2 && u < 0.29) ? 1 : 0; if(u > (this.twice ? 0.4 : 0.2)) this.blinkAt = -1; }
      if(this.eyesNow !== i.eyes) { goal = 1; if(this.shut > 0.85) this.eyesNow = i.eyes; }
      this.shut += clamp(goal - this.shut, -dt * 11, dt * 16);
      if(this.propNow !== i.prop) { this.propA -= dt * 9; if(this.propA <= 0) { this.propA = 0; this.propNow = i.prop; } } else this.propA = Math.min(1, this.propA + dt * 5.5);
    }
    const v = this.sp.v, F = this.facing, face: Face = {eyes: this.eyesNow, mouth: i.mouth, brows: i.brows, cheeks: i.cheeks, lid: i.lid, lx: Q(this.lx, 6), ly: Q(-this.ly, 6), shut: Q(this.shut, 5), vol: Q(this.vol, 6)};
    // skelet. Ko'tarilgan qo'l biroz cho'ziladi: katta bosh orqasida yo'qolib qolmaydi
    const reach = (a: number): V3 => { const k = smooth(0.9, 2, a); return [1 + k * 0.05, 1 + k * 0.42, 1 + k * 0.05]; };
    const sq = 1 + v.sq, wide = 1 / Math.sqrt(sq);
    const root = bone(ident(), [v.x, Math.max(0, v.y), 0], [v.pitch, v.yaw * F, v.roll * F], [wide, sq, wide], [0, 0, 0]);
    const J: Record<Exclude<Joint, 'free'>, M4> = {
      root, torso: root,
      head: bone(root, [0, HEAD_Y, 0.02], [v.hp, v.hy * F, v.hr * F], 1, [0, 0, 0]),
      armL: bone(root, [0.3, 0.68, 0], [-(F > 0 ? v.lf : v.rf), 0, F > 0 ? v.la : v.ra], reach(F > 0 ? v.la : v.ra)),
      armR: bone(root, [-0.3, 0.68, 0], [-(F > 0 ? v.rf : v.lf), 0, -(F > 0 ? v.ra : v.la)], reach(F > 0 ? v.ra : v.la)),
      legL: bone(root, [0.19, 0.36, 0], [-v.ll, 0, 0]), legR: bone(root, [-0.19, 0.36, 0], [-v.rl, 0, 0]),
      tail: bone(root, [-0.17 * F, 0.68, -0.22], [0, F > 0 ? 0.25 : Math.PI - 0.25, -v.tail * F * 0.8], 1, [0, 0, 0])
    };
    const l = i.look, bare = l.hat === 'none';
    const list = [B.head(l.shape), B.hood(l.shape, bare), B.torso, B.arm(1), B.arm(-1), B.leg(1), B.leg(-1), B.boot(1), B.boot(-1), ...outfitParts[l.outfit], ...neckParts[l.neck], ...hatParts[l.hat],
      ...(l.glasses ? glassesParts : []), ...(l.headphones ? phoneParts : []), ...(extraParts[l.extra] || [])];
    const items: Item[] = list.filter((p) => p.at !== 'free').map((p) => ({part: p, m: J[p.at as 'root']}));
    if(l.hat === 'propeller') items.push({part: hatParts.propeller[2], m: bone(J.head, [0, 0.86, -0.035], [0, this.clock * 9, 0.06], 1, [0, 0, 0])});
    const free = (id: string, at: V3, rot: V3 = [0, 0, 0], s = 1, alpha = 1, from: M4 = ident()) => { if(s > 0.02 && alpha > 0.02) for(const p of PROP[id]) items.push({part: p, m: bone(from, at, rot, s, [0, 0, 0]), alpha: alpha < 1 ? alpha : undefined, glow: id === 'spark' || id === 'twinkle' ? 0.45 : 0}); };
    if(l.extra === 'snow') for(let k = 0; k < 9; k++) { const u = (this.clock * 0.16 + k * 0.111) % 1; free('snow', [Math.sin(k * 2.4) * 1.05 + Math.sin(this.clock + k) * 0.06, 2.3 - u * 2.1, Math.cos(k * 1.9) * 0.7 + 0.25], [0, 0, 0], 0.7 + (k % 3) * 0.25, Math.min(1, u * 6, (1 - u) * 6)); }
    if(l.extra === 'sparkle') [[-0.95, 1.7], [0.95, 1.1], [-0.85, 0.55]].forEach(([x, y], k) => { const u = 0.5 + 0.5 * Math.sin(this.clock * 2.2 + k * 2.1); free('twinkle', [x, y, 0.2], [0, 0, u * 0.5], 0.35 + u * 0.75); });
    this.props(free, J);
    if(!gl!.prep(items.map((x) => x.part), budget)) { this.key = ''; this.wait = true; return false; }
    this.wait = false;
    const occ = point(J.head, [0, -0.02, 0]);
    gl!.draw(w, h, items, {...camera, look: l, face, occ: [occ, 0.56], shadow: [v.x, 0.02, clamp(1 - v.y * 1.1, 0.25, 1)], night});
    if(this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    const g = this.cv.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    g.drawImage(gl!.cv, 0, 0, w, h, 0, 0, w, h);
    return true;
  }

  private props(free: (id: string, at: V3, rot?: V3, s?: number, alpha?: number, from?: M4) => void, J: Record<'head' | 'armL' | 'armR' | 'root', M4>) {
    const F = this.facing, t = this.since, c = this.clock, a = this.propA * (2 - this.propA) * (1 + 0.25 * Math.sin(this.propA * Math.PI)), S = Math.sin;
    const hand = F > 0 ? J.armR : J.armL, hx = -0.29 * F;                        // gavdaning tashqi qo'li
    const top: V3 = [0.82 * F, 1.95 + S(c * 2) * 0.03, 0.1];
    const rise = (id: string, n: number, x0: number, s: number) => { for(let k = 0; k < n; k++) { const u = (c * 0.42 + k / n) % 1; free(id, [(x0 + S(u * 5 + k * 2) * 0.1) * F, 1.65 + u * 0.75, 0.25], [0, 0, S(c * 2 + k) * 0.2], a * s * (0.55 + u * 0.55), Math.min(1, u * 5, (1 - u) * 3.5)); } };
    switch(this.propNow) {
      case 'none': return;
      case 'laptop': free('laptop', [0, 0.38, 0.5], [0.05, 0, 0], a, 1, J.root); return;
      case 'bubble': free('bubble', [top[0] + 0.12 * F, top[1], top[2]], [0, 0, S(c * 1.4) * 0.03], a * 1.1); return;
      case 'plane': {
        const u = this.still ? 0.35 : smooth(0.3, 1.25, t);
        if(this.input.motion !== 'throw') { free('plane', [hx, 0.2, 0.12], [0.9, 0.5 * F, 0], a * 0.9, 1, hand); return; }
        const at = bone(ident(), [(0.55 + u * 1.0) * F, 1.3 + u * 0.95 + S(u * 5) * 0.08, 0.45], [0, 0, (2.15 + S(u * 5) * 0.2) * F], 1, [0, 0, 0]);
        free('plane', [0, 0, 0], [0.95, 0, 0.3 * F], a * 1.3 * (1 - u * 0.35), clamp((1 - u) * 5, 0, 1), at); return;
      }
      case 'clock': free('clock', top, [0, -0.15 * F, 0], a * 1.1); free('hand', top, [0, -0.15 * F, -c * 3], a * 1.1); free('hand', top, [0, -0.15 * F, -c * 0.4 - 1], a * 0.8); return;
      case 'sparks': for(let k = 0; k < 3; k++) { const q = 0.75 + 0.3 * S(c * 7 + k * 0.9), an = -0.35 - k * 0.5; free('spark', [(0.78 + S(-an) * 0.2 * q) * F, 1.62 + Math.cos(an) * 0.24 * q - k * 0.03, 0.15], [0, 0, an * F], a * q * 1.05); } return;
      case 'broom': free('broom', [hx * 0.9, 0.24, 0.3], [0.35, 0, -0.35 * F], a, 1, hand); return;
      case 'pencil': free('pencil', [hx, 0.24, 0.16], [0.7, 0, 0.35 * F], a * 1.15, 1, hand); return;
      case 'glass': free('glass', [hx * 0.92, 0.2, 0.18], [1.5, 0, 0.75 * F], a * 1.25, 1, hand); return;
      case 'cloud': free('cloud', [top[0], top[1] + 0.08, 0.1], [0, 0, 0], a * 1.1); { const u = (c * 1.1) % 1; free('up', [top[0], top[1] - 0.12 + u * 0.24, 0.32], [0, 0, 0], a, Math.min(1, u * 4, (1 - u) * 4)); } return;
      case 'zzz': rise('zz', 3, 0.62, 1.1); return;
      case 'hearts': rise('heart', 3, 0.72, 0.5); return;
      case 'note': rise('note', 2, 0.78, 0.9); return;
      case 'heart': {
        const u = this.still ? 0 : smooth(0.5, 1.4, t);
        free('heart', [(0.12 + u * 1.2) * F, 0.62 + u * 1.3, 0.62], [0, S(c * 2) * 0.2, -0.1 * F], a * (0.85 - u * 0.3), clamp((1 - u) * 4, 0, 1)); return;
      }
      case 'wifi': free('wifi', top, [0, 0, 0], a * 1.05, 0.8 + 0.2 * S(c * 5)); return;
      case 'question': free('ask', top, [0, S(c * 2) * 0.35, -0.12 * F], a * 1.05); return;
      case 'bang': free('bang', top, [0, 0, -0.15 * F], a * 1.05); return;
      case 'anger': free('anger', [0.52 * F, 0.42, 0.5], [0, 0.4 * F, 0], a * (1 + 0.12 * S(c * 9)), 1, J.head); return;
      case 'tear': { const u = this.still ? 0.35 : (c * 0.55) % 1; free('tear', [0.36 * F, -0.2 - u * 0.3, 0.52 - u * 0.03], [0, 0, 0], a * 1.1, Math.min(1, u * 6, (1 - u) * 4), J.head); return; }
      case 'check': free('check', top, [0, S(c * 2) * 0.2, 0], a * 1.05); return;
      case 'trophy': free('trophy', [top[0], top[1] + 0.02, 0.1], [0, c * 1.5, 0], a * 1.15); return;
    }
  }
}
PROP.plane = [S('plane', 'sky', () => ball(0, 0, 0, 1), 1, 1)];               // to'ri planeMesh() dan

// ---------------------------------------------------------------- umumiy chizish sikli
export type Host = {el: HTMLElement; model: Model; /** eni, px */ width: () => number};
const hosts = new Set<Host & {born?: number; seen?: boolean; at?: number}>();
let raf = 0, night = false, nightAt = 0;
export function mount(h: Host) { hosts.add(h); if(!raf && !document.hidden) raf = requestAnimationFrame(tick); }
export function unmount(h: Host) { hosts.delete(h); }
function tick(t: number) {
  raf = 0;
  if(t - nightAt > 500) { nightAt = t; night = document.documentElement.classList.contains('night'); }
  let left = 8;                                                                 // bir kadrda shakl yasashga ko'pi bilan 8 ms
  for(const h of hosts) {
    h.born ??= t;
    if(!h.el.isConnected) { if(h.seen || t - h.born > 15_000) hosts.delete(h); continue; }
    h.seen = true;
    if(h.el.closest('.tzc-gone')) continue;                                     // yashirin turganda umuman chizilmaydi
    const m = h.model, still = !!h.el.closest('.tzc-static');
    if(m.still !== still) { m.still = still; m.refresh(); }
    m.lite = !!h.el.closest('.tzc-lite');
    m.facing = h.el.closest('.tzc-flip') ? -1 : 1;
    // tinch turganda 30 kadr, harakatda 60; uxlaganda va kuchsiz qurilmada kamroq (batareya)
    const gap = m.wait ? 0 : m.still ? 200 : m.input.sleep ? 66 : m.lite ? 40 : m.busy ? 0 : 31;
    if(h.at && t - h.at < gap - 3) continue;
    h.at = t;
    const t0 = performance.now();
    try { m.frame(t, h.width(), night, m.lite ? 1.5 : 3, Math.max(0, left)); } catch(e) { failed = true; gl = null; console.warn('[tozachi] 3D to\'xtadi', e); }
    if(!gl && failed) { hosts.clear(); window.dispatchEvent(new Event('tozachi-3d-off')); return; }
    if(m.wait) left -= performance.now() - t0;
  }
  if(hosts.size) raf = requestAnimationFrame(tick);
}
if(typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if(!document.hidden && hosts.size && !raf) raf = requestAnimationFrame(tick); });

/** Bitta tayyor rasm (stiker): harakatning eng ifodali lahzasi. */
export function still3d(i: Input, side: number): HTMLCanvasElement | null {
  if(!ready3d()) return null;
  const m = new Model(i);
  m.still = true;
  const css = side / FRAME.h / (window.devicePixelRatio || 1);
  return m.frame(1, css, false, 9) ? m.cv : null;
}
