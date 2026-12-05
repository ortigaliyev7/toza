// Tozachi personajining yagona vektor dizayni (SVG). Barcha holatlar shu bitta personajdan: ko'z, og'iz, qosh, qo'l va
// narsalar alohida qatlamlar, CSS (`mascot-css.ts`) ularni `data-*` atributlari bo'yicha almashtiradi va harakatlantiradi.
// Uslub: oq tomchi shaklidagi tana, tepada firuza «to'lqin», peshonada yulduzcha, bo'ynida bandana (Toza belgisiga mos).
import type {Face, Look} from './mascot-core';

/** Yuz ifodasi → ko'z / og'iz / qosh varianti. */
export const FACE_PARTS: Record<Face, {eyes: string; mouth: string; brows: string; cheeks?: 1; lid?: 1}> = {
  idle: {eyes: 'open', mouth: 'base', brows: 'none'},
  happy: {eyes: 'arc', mouth: 'grin', brows: 'none', cheeks: 1},
  joy: {eyes: 'arc', mouth: 'grin', brows: 'none', cheeks: 1},
  excited: {eyes: 'big', mouth: 'grin', brows: 'up', cheeks: 1},
  sad: {eyes: 'open', mouth: 'frown', brows: 'sad'},
  surprised: {eyes: 'big', mouth: 'o', brows: 'up'},
  curious: {eyes: 'open', mouth: 'small', brows: 'one'},
  thinking: {eyes: 'open', mouth: 'side', brows: 'one'},
  waiting: {eyes: 'open', mouth: 'flat', brows: 'none'},
  love: {eyes: 'heart', mouth: 'grin', brows: 'none', cheeks: 1},
  sleepy: {eyes: 'open', mouth: 'small', brows: 'none', lid: 1},
  sleep: {eyes: 'closed', mouth: 'small', brows: 'none'},
  confused: {eyes: 'spiral', mouth: 'wavy', brows: 'one'},
  angry: {eyes: 'open', mouth: 'frown', brows: 'angry'},
  focus: {eyes: 'open', mouth: 'small', brows: 'none'},
  worried: {eyes: 'open', mouth: 'wavy', brows: 'sad'},
  sing: {eyes: 'arc', mouth: 'o', brows: 'none', cheeks: 1}
};
export const EYE_VARIANTS = ['open', 'big', 'arc', 'closed', 'heart', 'spiral'];
export const MOUTH_VARIANTS = ['smile', 'grin', 'small', 'o', 'flat', 'frown', 'wavy', 'side'];
export const BROW_VARIANTS = ['up', 'sad', 'angry', 'one'];
export const PROPS = ['note', 'trophy', 'laptop', 'bubble', 'plane', 'clock', 'sparks', 'broom', 'pencil', 'glass', 'cloud', 'zzz', 'heart', 'hearts', 'wifi', 'question', 'bang', 'anger', 'tear', 'check'];

/** Rang yorqinligi (0..1): to'q tanada chiziqlar och rangda bo'ladi. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

const HEAD: Record<Look['shape'], {d: string; crest: string; top: number; mark: number}> = {
  drop: {
    d: 'M60 8C66 22 94 34 94 62C94 84 79 96 60 96C41 96 26 84 26 62C26 38 50 26 60 8Z',
    crest: 'M60 8C72 18 92 30 93 54C86 40 74 33 63 32C70 25 67 16 60 8ZM58 14C55 20 50 24 46 27C52 22 55 18 58 14Z', top: 26, mark: 42
  },
  round: {
    d: 'M60 20C83 20 96 37 96 60C96 83 80 96 60 96C40 96 24 83 24 60C24 37 37 20 60 20Z',
    crest: 'M58 21C55 12 62 4 74 5C67 9 65 14 66 21C70 15 77 13 84 16C76 18 72 22 70 27C66 24 62 22 58 21Z', top: 22, mark: 40
  },
  tall: {
    d: 'M60 3C68 19 90 31 90 62C90 86 77 98 60 98C43 98 30 86 30 62C30 33 52 21 60 3Z',
    crest: 'M60 3C71 14 89 28 89 54C83 38 73 30 63 29C69 21 66 12 60 3Z', top: 22, mark: 40
  }
};
const MARK: Record<Look['mark'], (y: number) => string> = {
  star: (y) => `<path class="tzc-acc" d="M60 ${y - 7}Q61.6 ${y - 1.6} 67 ${y}Q61.6 ${y + 1.6} 60 ${y + 7}Q58.4 ${y + 1.6} 53 ${y}Q58.4 ${y - 1.6} 60 ${y - 7}Z"/>`,
  heart: (y) => `<path class="tzc-acc" d="M60 ${y + 5}C52 ${y} 54 ${y - 6} 60 ${y - 2.5}C66 ${y - 6} 68 ${y} 60 ${y + 5}Z"/>`,
  moon: (y) => `<path class="tzc-acc" d="M63 ${y - 6}A6.5 6.5 0 1 0 63 ${y + 6}A5 5 0 1 1 63 ${y - 6}Z"/>`,
  none: () => ''
};
const EYE_SIZE: Record<Look['eyes'], [number, number]> = {round: [6, 6], oval: [5, 7.5], big: [6.6, 8.6], calm: [4.4, 5.2]};

function eyesOpen(l: Look, big = false) {
  const [rx0, ry0] = EYE_SIZE[l.eyes];
  const k = big ? 1.18 : 1, rx = rx0 * k, ry = ry0 * k;
  const one = (x: number) => `<g class="tzc-eye"><ellipse class="tzc-iris" cx="${x}" cy="63" rx="${rx}" ry="${ry}"/>` +
    `<circle class="tzc-hl" cx="${x + rx * 0.35}" cy="${63 - ry * 0.4}" r="${Math.max(1.5, rx * 0.34)}"/>` +
    (l.eyes === 'big' || big ? `<circle class="tzc-hl" cx="${x - rx * 0.35}" cy="${63 + ry * 0.4}" r="${Math.max(0.9, rx * 0.17)}"/>` : '') + '</g>';
  return one(47) + one(73);
}

/** Personaj SVG'si (ichki qismi). Ranglar CSS o'zgaruvchilarida: `--tzc-body`, `--tzc-accent`, `--tzc-eye`, `--tzc-line`. */
export function mascotSvg(l: Look, idPrefix = 'tzc'): string {
  const head = HEAD[l.shape];
  const v = (kind: string, name: string, body: string) => `<g class="tzc-v" data-${kind}="${name}">${body}</g>`;
  const eyes = [
    v('e', 'open', `<g class="tzc-look">${eyesOpen(l)}</g>`),
    v('e', 'big', `<g class="tzc-look">${eyesOpen(l, true)}</g>`),
    v('e', 'arc', '<path class="tzc-stroke tzc-eyeline" d="M41 65Q47 57 53 65M67 65Q73 57 79 65"/>'),
    v('e', 'closed', '<path class="tzc-stroke tzc-eyeline" d="M41 62Q47 68 53 62M67 62Q73 68 79 62"/>'),
    v('e', 'heart', '<path class="tzc-heart" d="M47 69C39 63 41 56 47 59.5C53 56 55 63 47 69ZM73 69C65 63 67 56 73 59.5C79 56 81 63 73 69Z"/>'),
    v('e', 'spiral', '<path class="tzc-stroke tzc-eyeline tzc-thin" d="M47 63m-1 0a1 1 0 1 1 2 0a3 3 0 1 1-6 0a5 5 0 1 1 10 0M73 63m-1 0a1 1 0 1 1 2 0a3 3 0 1 1-6 0a5 5 0 1 1 10 0"/>')
  ].join('');
  const mouths = [
    v('m', 'smile', '<path class="tzc-stroke" d="M54 76Q60 82 66 76"/>'),
    v('m', 'grin', '<path class="tzc-mouth" d="M52.5 74.5Q60 86 67.5 74.5Z"/><path class="tzc-tongue" d="M56 80.5Q60 77.5 64 80.5Q60 84 56 80.5Z"/>'),
    v('m', 'small', '<path class="tzc-stroke" d="M56.5 77Q60 79.5 63.5 77"/>'),
    v('m', 'o', '<ellipse class="tzc-mouth" cx="60" cy="78" rx="3.2" ry="4"/>'),
    v('m', 'flat', '<path class="tzc-stroke" d="M56 78H64"/>'),
    v('m', 'frown', '<path class="tzc-stroke" d="M54.5 80Q60 74.5 65.5 80"/>'),
    v('m', 'wavy', '<path class="tzc-stroke" d="M53 78Q55.5 75 58 78T63 78T68 78"/>'),
    v('m', 'side', '<path class="tzc-stroke" d="M57 78Q62 79 65 76"/>')
  ].join('');
  const brows = [
    v('b', 'up', '<path class="tzc-stroke tzc-thin" d="M42 51Q47 47 52 50M68 50Q73 47 78 51"/>'),
    v('b', 'sad', '<path class="tzc-stroke tzc-thin" d="M42 53Q47 52 51 48M69 48Q73 52 78 53"/>'),
    v('b', 'angry', '<path class="tzc-stroke tzc-thin" d="M42 49L52 54M68 54L78 49"/>'),
    v('b', 'one', '<path class="tzc-stroke tzc-thin" d="M68 50Q73 45 78 49"/>')
  ].join('');
  const lid = '<g class="tzc-lid"><path class="tzc-skin" d="M40 63V53H55V63Q47 59 40 63ZM65 63V53H80V63Q73 59 65 63Z"/><path class="tzc-stroke tzc-thin" d="M40.5 62.6Q47 58.6 54.5 62.6M65.5 62.6Q73 58.6 79.5 62.6"/></g>';
  const cheeks = `<g class="tzc-cheeks${l.extra === 'blush' ? ' tzc-always' : ''}"><ellipse cx="39" cy="73" rx="5" ry="2.8"/><ellipse cx="81" cy="73" rx="5" ry="2.8"/></g>`;

  const neck: Record<Look['neck'], string> = {
    bandana: '<path class="tzc-acc tzc-edge" d="M35 87Q60 99 85 87L82 95Q60 105 38 95Z"/><path class="tzc-acc tzc-edge" d="M50 96L60 112L70 96Q60 100 50 96Z"/><path class="tzc-hl" d="M60 100.5Q60.7 102.8 63 103.5Q60.7 104.2 60 106.5Q59.3 104.2 57 103.5Q59.3 102.8 60 100.5Z"/>',
    scarf: '<path class="tzc-acc tzc-edge" d="M34 87Q60 100 86 87L85 96Q60 107 35 96Z"/><path class="tzc-acc tzc-edge tzc-tail" d="M72 96L80 114L72 116L66 99Z"/>',
    bow: '<path class="tzc-acc tzc-edge" d="M60 97L48 91V103ZM60 97L72 91V103Z"/><circle class="tzc-acc tzc-edge" cx="60" cy="97" r="3"/>',
    none: ''
  };
  const outfit: Record<Look['outfit'], string> = {
    none: '',
    tee: '<path class="tzc-acc tzc-edge tzc-soft" d="M40 94Q60 102 80 94L83 108Q60 120 37 108Z"/>',
    hoodie: '<path class="tzc-acc tzc-edge tzc-soft" d="M38 92Q60 104 82 92L85 110Q60 122 35 110Z"/><path class="tzc-stroke tzc-thin" d="M52 108H68"/>'
  };
  const t = head.top;
  const hats: Record<Look['hat'], string> = {
    none: '',
    cap: `<path class="tzc-acc tzc-edge" d="M36 ${t + 12}Q38 ${t - 8} 62 ${t - 9}Q84 ${t - 8} 85 ${t + 10}Q60 ${t + 4} 36 ${t + 12}Z"/><path class="tzc-acc tzc-edge" d="M78 ${t + 9}Q96 ${t + 8} 104 ${t + 14}Q90 ${t + 16} 80 ${t + 15}Z"/><circle class="tzc-line-fill" cx="61" cy="${t - 9}" r="2"/>`,
    hat: `<ellipse class="tzc-acc tzc-edge" cx="60" cy="${t + 9}" rx="34" ry="6"/><path class="tzc-acc tzc-edge" d="M43 ${t + 8}V${t - 10}Q60 ${t - 16} 77 ${t - 10}V${t + 8}Z"/><path class="tzc-band" d="M43 ${t + 1}H77V${t + 6}H43Z"/>`,
    beanie: `<path class="tzc-acc tzc-edge" d="M35 ${t + 13}Q35 ${t - 12} 60 ${t - 12}Q85 ${t - 12} 85 ${t + 13}Z"/><path class="tzc-band" d="M34 ${t + 8}H86V${t + 15}H34Z"/><circle class="tzc-acc tzc-edge" cx="60" cy="${t - 14}" r="5"/>`,
    crown: `<path class="tzc-gold tzc-edge" d="M42 ${t + 10}L40 ${t - 8}L50 ${t}L60 ${t - 13}L70 ${t}L80 ${t - 8}L78 ${t + 10}Z"/><circle class="tzc-acc" cx="60" cy="${t + 4}" r="2.6"/>`,
    santa: `<path class="tzc-red tzc-edge" d="M36 ${t + 11}Q40 ${t - 14} 64 ${t - 12}Q86 ${t - 8} 96 ${t + 6}L90 ${t + 9}Q82 ${t - 2} 76 ${t - 1}L84 ${t + 11}Z"/><path class="tzc-cloud tzc-edge" d="M33 ${t + 8}Q60 ${t + 2} 87 ${t + 8}V${t + 15}Q60 ${t + 9} 33 ${t + 15}Z"/><circle class="tzc-cloud tzc-edge" cx="95" cy="${t + 9}" r="5"/>`,
    doppi: `<path class="tzc-doppi tzc-edge" d="M38 ${t + 12}L41 ${t - 6}Q60 ${t - 11} 79 ${t - 6}L82 ${t + 12}Q60 ${t + 7} 38 ${t + 12}Z"/><path class="tzc-stroke tzc-thin tzc-white" d="M41 ${t - 6}Q60 ${t - 1} 79 ${t - 6}M60 ${t - 9}V${t + 8}"/><path class="tzc-white-fill" d="M48 ${t + 4}q3 -6 6 0q-3 3 -6 0ZM66 ${t + 4}q3 -6 6 0q-3 3 -6 0Z"/>`,
    propeller: `<path class="tzc-acc tzc-edge" d="M37 ${t + 12}Q38 ${t - 8} 60 ${t - 8}Q82 ${t - 8} 83 ${t + 12}Q60 ${t + 5} 37 ${t + 12}Z"/><path class="tzc-line-fill" d="M59 ${t - 8}H61V${t - 15}H59Z"/><g class="tzc-prop-blade" style="transform-origin:60px ${t - 15}px"><path class="tzc-gold tzc-edge" d="M60 ${t - 15}Q49 ${t - 20} 45 ${t - 15}Q49 ${t - 11} 60 ${t - 15}ZM60 ${t - 15}Q71 ${t - 20} 75 ${t - 15}Q71 ${t - 11} 60 ${t - 15}Z"/></g>`
  };
  const headphones = l.headphones ? `<path class="tzc-stroke tzc-band-line" d="M27 62Q27 ${t - 2} 60 ${t - 2}Q93 ${t - 2} 93 62"/><rect class="tzc-acc tzc-edge" x="20" y="54" width="11" height="18" rx="5"/><rect class="tzc-acc tzc-edge" x="89" y="54" width="11" height="18" rx="5"/>` : '';
  const glasses = l.glasses ? '<g class="tzc-glasses"><circle cx="47" cy="63" r="9.5"/><circle cx="73" cy="63" r="9.5"/><path d="M56.5 62Q60 59.5 63.5 62M37.5 61L30 58M82.5 61L90 58"/></g>' : '';
  const extra: Record<Look['extra'], string> = {
    none: '', blush: '',
    snow: '<g class="tzc-snow"><circle cx="16" cy="20" r="2.4"/><circle cx="104" cy="40" r="2"/><circle cx="24" cy="70" r="1.6"/><circle cx="100" cy="88" r="2.2"/><circle cx="10" cy="46" r="1.4"/></g>',
    lantern: '<g class="tzc-lantern"><path class="tzc-stroke tzc-thin" d="M104 52V60"/><path class="tzc-gold tzc-edge" d="M98 62H110L108 78H100Z"/><path class="tzc-acc tzc-edge" d="M97 60H111V63H97ZM99 78H109V81H99Z"/></g>',
    tulips: `<g class="tzc-tulips"><path class="tzc-stroke tzc-thin tzc-green" d="M30 ${t + 26}Q32 ${t + 16} 33 ${t + 10}M88 ${t + 26}Q87 ${t + 16} 86 ${t + 10}"/><path class="tzc-red tzc-edge" d="M29 ${t + 10}L30 ${t + 2}L33 ${t + 6}L36 ${t + 2}L37 ${t + 10}Q33 ${t + 14} 29 ${t + 10}Z"/><path class="tzc-pink tzc-edge" d="M82 ${t + 10}L83 ${t + 2}L86 ${t + 6}L89 ${t + 2}L90 ${t + 10}Q86 ${t + 14} 82 ${t + 10}Z"/></g>`,
    sparkle: '<g class="tzc-aura"><path class="tzc-gold" d="M18 30Q19 34 23 35Q19 36 18 40Q17 36 13 35Q17 34 18 30Z"/><path class="tzc-acc" d="M100 70Q100.8 73 104 74Q100.8 75 100 78Q99.2 75 96 74Q99.2 73 100 70Z"/></g>',
    flower: `<g class="tzc-flower"><circle class="tzc-pink" cx="38" cy="${t + 12}" r="4"/><circle class="tzc-pink" cx="44" cy="${t + 8}" r="4"/><circle class="tzc-pink" cx="45" cy="${t + 15}" r="4"/><circle class="tzc-pink" cx="39" cy="${t + 19}" r="4"/><circle class="tzc-gold" cx="41.5" cy="${t + 13.5}" r="3"/></g>`
  };

  const props: Record<string, string> = {
    note: '<g class="tzc-notes"><path class="tzc-line-fill" d="M96 34V18L108 15V30"/><circle class="tzc-line-fill" cx="94" cy="34" r="3.2"/><circle class="tzc-line-fill" cx="106" cy="30" r="3.2"/><path class="tzc-acc" d="M86 50V42L92 41V48"/><circle class="tzc-acc" cx="84.5" cy="50" r="2.2"/></g>',
    trophy: '<g class="tzc-trophy"><path class="tzc-gold tzc-edge" d="M92 10H110V20Q110 30 101 31Q92 30 92 20Z"/><path class="tzc-stroke tzc-thin tzc-goldline" d="M92 14H87Q87 22 93 23M110 14H115Q115 22 109 23"/><path class="tzc-gold tzc-edge" d="M99 31H103V37H107V40H95V37H99Z"/></g>',
    laptop: '<path class="tzc-screen tzc-edge" d="M36 84H84L80 104H40Z"/><path class="tzc-hl" d="M60 88Q61 92 64 93Q61 94 60 98Q59 94 56 93Q59 92 60 88Z"/><path class="tzc-screen2 tzc-edge" d="M28 104H92Q92 110 86 110H34Q28 110 28 104Z"/>',
    bubble: '<circle class="tzc-cloud tzc-edge" cx="88" cy="35" r="2.4"/><circle class="tzc-cloud tzc-edge" cx="93" cy="28" r="3.6"/><rect class="tzc-cloud tzc-edge" x="92" y="6" width="26" height="17" rx="8.5"/><g class="tzc-dots"><circle cx="99" cy="14.5" r="1.8"/><circle cx="105" cy="14.5" r="1.8"/><circle cx="111" cy="14.5" r="1.8"/></g>',
    plane: '<g class="tzc-plane"><path class="tzc-acc tzc-edge" d="M90 44L116 32L104 58L100 48Z"/><path class="tzc-stroke tzc-thin tzc-accline" d="M100 48L116 32M84 56L92 52M86 62L94 58"/></g>',
    clock: '<g class="tzc-clockface"><circle class="tzc-cloud tzc-edge" cx="100" cy="20" r="11"/><path class="tzc-stroke tzc-thin tzc-hand1" d="M100 20V13"/><path class="tzc-stroke tzc-thin tzc-hand2" d="M100 20H106"/></g><g class="tzc-dots"><circle cx="94" cy="38" r="1.6"/><circle cx="100" cy="38" r="1.6"/><circle cx="106" cy="38" r="1.6"/></g>',
    sparks: '<g class="tzc-sparks"><path d="M94 22L100 10M101 28L112 20M104 37L116 35"/></g>',
    broom: '<g class="tzc-broom"><path class="tzc-wood" d="M88 76L64 118" /><path class="tzc-straw tzc-edge" d="M60 112L72 120L64 128L52 124Z"/></g><g class="tzc-dust"><circle cx="42" cy="122" r="3"/><circle cx="35" cy="118" r="2.2"/><circle cx="30" cy="123" r="1.6"/></g>',
    pencil: '<g class="tzc-pencil"><path class="tzc-gold tzc-edge" d="M86 98L104 72L109 75.5L91 101.5Z"/><path class="tzc-pink tzc-edge" d="M104 72L106.5 68.5L111.5 72L109 75.5Z"/><path class="tzc-line-fill" d="M86 98L85 104L91 101.5Z"/></g><path class="tzc-stroke tzc-thin tzc-accline tzc-squig" d="M70 118Q76 114 82 118T94 118"/>',
    glass: '<g class="tzc-mag"><circle class="tzc-lens tzc-edge" cx="96" cy="58" r="10"/><path class="tzc-stroke tzc-handle" d="M103 66L112 77"/></g>',
    cloud: '<g class="tzc-cloudup"><path class="tzc-cloud tzc-edge" d="M86 30A8 8 0 0 1 94 18A10 10 0 0 1 112 20A7 7 0 0 1 112 34H90A5 5 0 0 1 86 30Z"/><path class="tzc-stroke tzc-thin tzc-accline tzc-arrow" d="M100 32V22M96 26L100 22L104 26"/></g>',
    zzz: '<g class="tzc-zzz"><text x="88" y="34">z</text><text x="97" y="24">z</text><text x="106" y="13">Z</text></g>',
    heart: '<path class="tzc-heart tzc-fly" d="M98 64C86 56 89 46 98 51C107 46 110 56 98 64Z"/>',
    hearts: '<g class="tzc-hearts"><path class="tzc-heart" d="M96 30C89 25 91 19 96 22C101 19 103 25 96 30Z"/><path class="tzc-heart" d="M24 40C19 36 20.5 31.5 24 34C27.5 31.5 29 36 24 40Z"/><path class="tzc-heart" d="M106 50C102 47 103 43.5 106 45.5C109 43.5 110 47 106 50Z"/></g>',
    wifi: '<g class="tzc-wifi"><path class="tzc-stroke tzc-thin" d="M88 24Q100 13 112 24M92 29Q100 22 108 29"/><circle class="tzc-line-fill" cx="100" cy="33" r="2"/><path class="tzc-stroke tzc-danger" d="M89 14L111 36"/></g>',
    question: '<text class="tzc-mark-text" x="94" y="30">?</text>',
    bang: '<g class="tzc-bang"><text class="tzc-mark-text" x="96" y="30">!</text><path class="tzc-stroke tzc-thin tzc-goldline" d="M84 22L88 26M110 16L106 21"/></g>',
    anger: '<path class="tzc-stroke tzc-danger tzc-vein" d="M84 30Q88 34 92 30M84 38Q88 34 92 38M86 28Q90 34 86 40M90 28Q86 34 90 40"/>',
    tear: '<path class="tzc-tear" d="M40 66Q37 72 40 75Q43 72 40 66Z"/>',
    check: '<g class="tzc-check"><circle class="tzc-ok" cx="100" cy="22" r="10"/><path class="tzc-stroke tzc-white" d="M95 22L99 26L106 18"/></g>'
  };

  return `<svg class="tzc-svg" viewBox="0 0 120 132" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    `<ellipse class="tzc-shadow" cx="60" cy="126" rx="28" ry="4.5"/>` +
    `<g class="tzc-root"><g class="tzc-squash">` +
      `<g class="tzc-feet"><ellipse class="tzc-skin tzc-edge" cx="49" cy="119" rx="9" ry="6"/><ellipse class="tzc-skin tzc-edge" cx="71" cy="119" rx="9" ry="6"/></g>` +
      `<g class="tzc-arm tzc-arm-l"><path class="tzc-skin tzc-edge" d="M38 92Q26 98 27 108Q32 112 37 106Q40 100 43 97Z"/></g>` +
      `<g class="tzc-torso"><path class="tzc-skin tzc-edge" d="M38 90Q36 118 60 118Q84 118 82 90Z"/>${outfit[l.outfit]}</g>` +
      `<g class="tzc-arm tzc-arm-r"><path class="tzc-skin tzc-edge" d="M82 92Q94 98 93 108Q88 112 83 106Q80 100 77 97Z"/></g>` +
      `<g class="tzc-neck">${neck[l.neck]}</g>` +
      `<g class="tzc-head">` +
        `<path class="tzc-skin tzc-edge tzc-headshape" d="${head.d}"/>` +
        `<path class="tzc-acc" d="${head.crest}"/>` +
        MARK[l.mark](head.mark) +
        `<g class="tzc-face"><g class="tzc-blinker">${eyes}${lid}</g>${brows}${cheeks}<g class="tzc-mouthbox">${mouths}</g></g>` +
        glasses + headphones + hats[l.hat] + extra[l.extra] +
      `</g>` +
      `<g class="tzc-props">${Object.entries(props).map(([k, s]) => `<g class="tzc-p" data-p="${k}">${s}</g>`).join('')}</g>` +
    `</g></g></svg>`.replace(/\bid="/g, `id="${idPrefix}-`);
}
