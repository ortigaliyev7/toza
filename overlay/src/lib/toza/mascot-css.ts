// Tozachi uslublari: ranglar, yuz variantlarini almashtirish, tana harakatlari (keyframes), mikroharakatlar, joylashuv,
// hissiyotlar paneli. Faqat transform/opacity animatsiya qilinadi (GPU), kuchsiz qurilmada va Reduce Motion'da kamayadi.
import {BROW_VARIANTS, EYE_VARIANTS, MOUTH_VARIANTS, PROPS} from './mascot-svg';

const vis = (attr: string, list: string[], short: string) =>
  list.map((v) => `.tzc[data-${attr}="${v}"] .tzc-v[data-${short}="${v}"]`).join(',') + '{opacity:1;transform:none}';

export const MASCOT_CSS = `
.tzc{--tzc-body:#fff;--tzc-accent:#2DD4BF;--tzc-eye:#0F2A4A;--tzc-line:#0F2A4A;--tzc-k:1;--tzc-lx:0;--tzc-ly:0;--tzc-amp:1;
  position:relative;width:var(--tzc-w,64px);height:calc(var(--tzc-w,64px)*1.1);pointer-events:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.tzc-svg{width:100%;height:100%;overflow:visible;display:block}
.tzc-svg *{transform-box:view-box}
/* 3D personaj: rasm maydoni Tozachidan kattaroq (sakrash, qo'ldagi narsalar), bosishga xalaqit bermaydi */
.tzc-gl{position:absolute;left:50%;bottom:calc(var(--tzc-w,64px)*-.2);width:calc(var(--tzc-w,64px)*1.9);height:calc(var(--tzc-w,64px)*1.95);margin-left:calc(var(--tzc-w,64px)*-.95);max-width:none;pointer-events:none;display:block}
.tzc-skin{fill:var(--tzc-body)}
.tzc-edge{stroke:var(--tzc-line);stroke-width:1.8;stroke-linejoin:round}
.tzc-g1{stop-color:var(--tzc-body)}.tzc-g2{stop-color:var(--tzc-body)}
.tzc-h1,.tzc-h2{stop-color:var(--tzc-accent)}
.tzc-shine{fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;opacity:.55}
.tzc-irisglow{fill:var(--tzc-accent);opacity:.45}
@supports (color:color-mix(in srgb,red,blue)){
  .tzc-g2{stop-color:color-mix(in srgb,var(--tzc-body) 82%,var(--tzc-accent))}
  .tzc-h1{stop-color:color-mix(in srgb,var(--tzc-accent) 72%,#fff)}
  .tzc-h2{stop-color:color-mix(in srgb,var(--tzc-accent) 78%,#0F2A4A)}
  .tzc-edge{stroke:color-mix(in srgb,var(--tzc-accent) 40%,var(--tzc-line))}
}
.tzc-acc{fill:var(--tzc-accent)}
.tzc-soft{opacity:.92}
.tzc-band{fill:var(--tzc-line);opacity:.82}
.tzc-gold{fill:#FACC15}.tzc-pink{fill:#F9A8D4}.tzc-red{fill:#EF4444}.tzc-doppi{fill:#1F2937}.tzc-white-fill{fill:#fff}.tzc-green{stroke:#22C55E}
.tzc-snow circle{fill:#BFDBFE;animation:tzc-fall calc(3.2s/var(--tzc-k)) linear infinite}.tzc-snow circle:nth-child(2n){animation-delay:-1.4s}
.tzc-lantern{transform-origin:104px 52px;animation:tzc-swing 2.4s ease-in-out infinite}
@keyframes tzc-fall{0%{transform:translateY(-6px);opacity:0}20%{opacity:1}100%{transform:translateY(14px);opacity:0}}
@keyframes tzc-swing{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
.tzc[data-state="record"] .tzc-mouthbox{transform:scale(calc(.8 + var(--tzc-vol,0)*.5),calc(.45 + var(--tzc-vol,0)*1.6));transition:transform 70ms linear}
.tzc[data-prop="note"] .tzc-notes path,.tzc[data-prop="note"] .tzc-notes circle{animation:tzc-rise calc(1.6s/var(--tzc-k)) ease-out infinite}
.tzc[data-prop="trophy"] .tzc-trophy{transform-origin:101px 40px;animation:tzc-pop calc(700ms/var(--tzc-k)) ease-out 3}
.tzc-say{position:absolute;left:50%;bottom:calc(100% + 4px);transform:translateX(-30%) scale(.9);opacity:0;transition:opacity .2s,transform .25s cubic-bezier(.34,1.56,.64,1);
  background:var(--surface-color,#fff);color:var(--primary-text-color,#000);font:500 12px/1.3 var(--font-regular,system-ui);padding:6px 10px;border-radius:12px 12px 12px 4px;
  box-shadow:0 4px 14px rgba(0,0,0,.16);width:max-content;max-width:200px;pointer-events:none;white-space:normal}
.tzc-actor.tzc-right .tzc-say{transform:translateX(-70%) scale(.9);border-radius:12px 12px 4px 12px}
.tzc-say.on{opacity:1;transform:translateX(-30%) scale(1)}
.tzc-actor.tzc-right .tzc-say.on{transform:translateX(-70%) scale(1)}
.tzc-stage.tzc-front{z-index:2147483000}
.tzc-mood{position:absolute;right:-4px;top:-2px;font-size:15px;line-height:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.2));pointer-events:none}
.tzc-lock{font-size:10px;margin-left:3px}
.tz-seg button.tzc-locked{opacity:.5}
.tzc-sw.tzc-locked::after{content:"🔒";position:absolute;right:-6px;bottom:-6px;font-size:11px}
.tzc-ach{display:flex;align-items:center;gap:10px;padding:7px 0}
.tzc-ach i{font-style:normal;font-size:22px;width:30px;text-align:center}
.tzc-ach .tzc-bar{height:4px;border-radius:2px;background:var(--border-color,#dfe1e5);margin-top:4px;overflow:hidden}
.tzc-ach .tzc-bar span{display:block;height:100%;background:var(--primary-color,#0A84FF)}
.tzc-ach.done .tzc-bar span{background:#22C55E}
.tzc-sheet label.tzc-keep{display:flex;gap:8px;align-items:center;font-size:12px;margin:-2px 4px 10px;color:var(--secondary-text-color,#707579)}
.tzc-line-fill{fill:var(--tzc-line)}
.tzc-stroke{fill:none;stroke:var(--tzc-line);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.tzc-thin{stroke-width:2}
.tzc-eyeline{stroke:var(--tzc-eye);stroke-width:3.2}
.tzc-iris{fill:var(--tzc-eye)}
.tzc-hl{fill:#fff}
.tzc-mouth{fill:#5B1A2E}
.tzc-tongue{fill:#FB6B3A}
.tzc-heart{fill:#F43F5E}
.tzc-cheeks ellipse{fill:#F9A8D4;opacity:.75}
.tzc-shadow{fill:var(--tzc-accent);opacity:.22}
html.night .tzc-shadow{fill:#000;opacity:.35}
.tzc-screen{fill:#BFE3FF}.tzc-screen2{fill:#8CCFF3}
.tzc-cloud{fill:#fff}
.tzc-accline{stroke:var(--tzc-accent)}
.tzc-goldline{stroke:#FACC15}
.tzc-danger{stroke:#EF4444}
.tzc-white{stroke:#fff}
.tzc-ok{fill:#22C55E}
.tzc-wood{stroke:#A16207;stroke-width:3.4;stroke-linecap:round}
.tzc-straw{fill:#FACC15}
.tzc-dust circle{fill:#94A3B8;opacity:.5}
.tzc-lens{fill:#BFE3FF;fill-opacity:.55}
.tzc-handle{stroke-width:4.4}
.tzc-tear{fill:#60A5FA}
.tzc-mark-text{font:700 26px/1 system-ui,-apple-system,sans-serif;fill:var(--tzc-accent)}
.tzc-zzz text{font:700 12px/1 system-ui,-apple-system,sans-serif;fill:var(--tzc-accent)}
.tzc-dots circle{fill:var(--tzc-line)}
.tzc-sparks path{fill:none;stroke:#FACC15;stroke-width:3.4;stroke-linecap:round}
.tzc-glasses{fill:none;stroke:var(--tzc-line);stroke-width:2.2}
.tzc-glasses circle{fill:#BFE3FF;fill-opacity:.25}
.tzc-band-line{stroke-width:4}

/* yuz variantlari: data-eyes / data-mouth / data-brows bo'yicha bittasi ko'rinadi (almashish — yumshoq) */
.tzc-v{opacity:0;transition:opacity calc(120ms/var(--tzc-k)) ease-out,transform calc(160ms/var(--tzc-k)) ease-out;transform-origin:60px 66px}
${vis('eyes', EYE_VARIANTS, 'e')}
${vis('mouth', MOUTH_VARIANTS, 'm')}
${vis('brows', BROW_VARIANTS, 'b')}
.tzc-v[data-e]{transform:scale(.85)}
.tzc-cheeks{opacity:.45;transition:opacity .2s}.tzc[data-cheeks="1"] .tzc-cheeks,.tzc-cheeks.tzc-always{opacity:1}
.tzc-lid{opacity:0;transition:opacity .15s}.tzc[data-lid="1"] .tzc-lid{opacity:1}
.tzc-mouthbox{transform-origin:60px 78px;transform:scale(var(--tzc-mimic,1))}

/* narsalar */
.tzc-p{opacity:0;transform:scale(.6);transform-origin:96px 30px;transition:opacity .18s,transform .25s cubic-bezier(.34,1.56,.64,1)}
.tzc-p[data-p="laptop"],.tzc-p[data-p="broom"],.tzc-p[data-p="pencil"],.tzc-p[data-p="tear"]{transform-origin:60px 104px}
${PROPS.map((p) => `.tzc[data-prop="${p}"] .tzc-p[data-p="${p}"]`).join(',')}{opacity:1;transform:none}

/* ko'z: qarash yo'nalishi (ko'z qorachig'i) va ko'z qisish */
.tzc-look{transform:translate(calc(var(--tzc-lx)*2.6px),calc(var(--tzc-ly)*2.2px));transition:transform calc(260ms/var(--tzc-k)) cubic-bezier(.2,.8,.2,1)}
.tzc-face{transform:translate(calc(var(--tzc-lx)*1.4px),calc(var(--tzc-ly)*1px));transition:transform calc(320ms/var(--tzc-k)) cubic-bezier(.2,.8,.2,1)}
.tzc-blinker{transform-origin:60px 63px;transition:transform 70ms ease-in}
.tzc.tzc-blink .tzc-blinker{transform:scaleY(.08)}

/* asosiy qismlar: aylanish nuqtalari */
.tzc-root{transform-origin:60px 124px}
.tzc-squash{transform-origin:60px 124px}
.tzc-head{transform-origin:60px 96px;transition:transform calc(380ms/var(--tzc-k)) cubic-bezier(.34,1.4,.64,1)}
.tzc-arm-l{transform-origin:42px 102px;transition:transform calc(300ms/var(--tzc-k)) cubic-bezier(.34,1.4,.64,1)}
.tzc-arm-r{transform-origin:78px 102px;transition:transform calc(300ms/var(--tzc-k)) cubic-bezier(.34,1.4,.64,1)}

/* doimiy nafas olish (tirik) */
.tzc-squash{animation:tzc-breathe calc(3.6s/var(--tzc-k)) ease-in-out infinite}
@keyframes tzc-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(calc(1 + .012*var(--tzc-amp)),calc(1 + .03*var(--tzc-amp)))}}

/* mikroharakatlar (bo'sh turganda) */
.tzc[data-micro="tilt_left"] .tzc-head{transform:rotate(calc(-7deg*var(--tzc-amp)))}
.tzc[data-micro="tilt_right"] .tzc-head{transform:rotate(calc(7deg*var(--tzc-amp)))}
.tzc[data-micro="stretch"] .tzc-arm-l{transform:rotate(55deg)}
.tzc[data-micro="stretch"] .tzc-arm-r{transform:rotate(-55deg)}
.tzc[data-micro="hop"] .tzc-root{animation:tzc-hop calc(600ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1)}
.tzc[data-micro="wiggle"] .tzc-root{animation:tzc-wiggle calc(700ms/var(--tzc-k)) ease-in-out}
.tzc[data-micro="yawn"] .tzc-mouthbox{transform:scale(1.3,1.6) translateY(-1px)}

/* tana harakatlari (holatlar) */
.tzc[data-motion="bounce"] .tzc-root{animation:tzc-bounce calc(700ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 2}
.tzc[data-motion="jump"] .tzc-root{animation:tzc-jump calc(900ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 1}
.tzc[data-motion="jump"] .tzc-arm-l,.tzc[data-motion="spin"] .tzc-arm-l,.tzc[data-motion="catch"] .tzc-arm-l{transform:rotate(70deg)}
.tzc[data-motion="jump"] .tzc-arm-r,.tzc[data-motion="spin"] .tzc-arm-r,.tzc[data-motion="catch"] .tzc-arm-r{transform:rotate(-70deg)}
.tzc[data-motion="walk"] .tzc-root{animation:tzc-walk calc(420ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-motion="walk"] .tzc-arm-l{transform:rotate(14deg)}.tzc[data-motion="walk"] .tzc-arm-r{transform:rotate(-14deg)}
@keyframes tzc-walk{0%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(calc(-3px*var(--tzc-amp))) rotate(0)}100%{transform:translateY(0) rotate(4deg)}}
.tzc[data-motion="hop"] .tzc-root{animation:tzc-hop calc(620ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 1}
.tzc[data-motion="wave"] .tzc-arm-r{animation:tzc-wave calc(520ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-motion="wave"] .tzc-head{transform:rotate(calc(5deg*var(--tzc-amp)))}
.tzc[data-motion="type"] .tzc-arm-l{animation:tzc-tap calc(240ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-motion="type"] .tzc-arm-r{animation:tzc-tap calc(240ms/var(--tzc-k)) ease-in-out infinite alternate-reverse}
.tzc[data-motion="type"] .tzc-head{transform:rotate(-3deg) translateY(1px)}
.tzc[data-motion="nod"] .tzc-head{animation:tzc-nod calc(560ms/var(--tzc-k)) ease-in-out 2}
.tzc[data-motion="nod"] .tzc-arm-r{transform:rotate(-40deg)}
.tzc[data-motion="shake"] .tzc-head{animation:tzc-shake calc(420ms/var(--tzc-k)) ease-in-out 3}
.tzc[data-motion="sway"] .tzc-root{animation:tzc-sway calc(2.4s/var(--tzc-k)) ease-in-out infinite}
.tzc[data-motion="sway"] .tzc-arm-l{transform:rotate(-20deg)}
.tzc[data-motion="sweep"] .tzc-root{animation:tzc-sweep calc(520ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-motion="sweep"] .tzc-arm-r{transform:rotate(-25deg)}
.tzc[data-motion="sweep"] .tzc-dust{animation:tzc-puff calc(520ms/var(--tzc-k)) ease-out infinite}
.tzc[data-motion="droop"] .tzc-head{transform:rotate(6deg) translateY(2px)}
.tzc[data-motion="droop"] .tzc-squash{animation-duration:calc(5.2s/var(--tzc-k))}
.tzc[data-motion="float"] .tzc-root{animation:tzc-float calc(1.6s/var(--tzc-k)) ease-in-out infinite}
.tzc[data-motion="float"] .tzc-arrow{animation:tzc-up calc(900ms/var(--tzc-k)) ease-in-out infinite}
.tzc[data-motion="tremble"] .tzc-root{animation:tzc-tremble calc(140ms/var(--tzc-k)) linear infinite}
.tzc[data-motion="tilt"] .tzc-head{transform:rotate(calc(-9deg*var(--tzc-amp)))}
.tzc[data-motion="tilt"] .tzc-arm-r{transform:rotate(-95deg) translate(-4px,2px)}
.tzc[data-motion="lean"] .tzc-root{transform:rotate(calc(6deg*var(--tzc-amp))) translateX(2px)}
.tzc[data-motion="lean"] .tzc-arm-r{transform:rotate(-60deg)}
.tzc[data-motion="throw"] .tzc-arm-r{animation:tzc-throw calc(700ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 1 both}
.tzc[data-motion="throw"] .tzc-plane,.tzc[data-motion="throw"] .tzc-fly{animation:tzc-flyout calc(1.1s/var(--tzc-k)) cubic-bezier(.4,0,.2,1) .2s 1 both}
.tzc[data-motion="catch"] .tzc-root{animation:tzc-bounce calc(700ms/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 2}
.tzc[data-motion="spin"] .tzc-root{animation:tzc-together calc(1.1s/var(--tzc-k)) cubic-bezier(.3,.7,.4,1) 2}
.tzc[data-prop="hearts"] .tzc-hearts path{animation:tzc-rise calc(1.4s/var(--tzc-k)) ease-out infinite}
.tzc[data-prop="hearts"] .tzc-hearts path:nth-child(2){animation-delay:.35s}
.tzc[data-prop="hearts"] .tzc-hearts path:nth-child(3){animation-delay:.7s}
.tzc[data-prop="zzz"] .tzc-zzz text{animation:tzc-rise calc(2.2s/var(--tzc-k)) ease-out infinite}
.tzc[data-prop="zzz"] .tzc-zzz text:nth-child(2){animation-delay:.6s}
.tzc[data-prop="zzz"] .tzc-zzz text:nth-child(3){animation-delay:1.2s}
.tzc[data-prop="bubble"] .tzc-dots circle,.tzc[data-prop="clock"] .tzc-dots circle{animation:tzc-dot calc(1.2s/var(--tzc-k)) ease-in-out infinite}
.tzc-dots circle:nth-child(2){animation-delay:.2s!important}.tzc-dots circle:nth-child(3){animation-delay:.4s!important}
.tzc[data-prop="clock"] .tzc-hand1{transform-origin:100px 20px;animation:tzc-rot calc(2s/var(--tzc-k)) linear infinite}
.tzc[data-prop="sparks"] .tzc-sparks{transform-origin:100px 28px;animation:tzc-pop calc(800ms/var(--tzc-k)) ease-out infinite}
.tzc[data-prop="glass"] .tzc-mag{transform-origin:100px 64px;animation:tzc-scan calc(1.6s/var(--tzc-k)) ease-in-out infinite}
.tzc[data-prop="wifi"] .tzc-wifi{animation:tzc-blinkp 1.2s steps(2) infinite}
.tzc[data-prop="pencil"] .tzc-pencil{transform-origin:88px 100px;animation:tzc-write calc(380ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-prop="broom"] .tzc-broom{transform-origin:88px 76px;animation:tzc-broom calc(520ms/var(--tzc-k)) ease-in-out infinite alternate}
.tzc[data-prop="anger"] .tzc-vein{transform-origin:88px 34px;animation:tzc-pop calc(500ms/var(--tzc-k)) ease-in-out infinite}
.tzc[data-prop="tear"] .tzc-tear{animation:tzc-drip calc(1.6s/var(--tzc-k)) ease-in infinite}
.tzc-prop-blade{animation:tzc-spinx 1.1s linear infinite}
.tzc[data-face="sleep"] .tzc-squash,.tzc[data-face="sleepy"] .tzc-squash{animation-duration:calc(5.5s/var(--tzc-k))}

@keyframes tzc-bounce{0%,100%{transform:translateY(0)}35%{transform:translateY(calc(-7px*var(--tzc-amp))) scale(.98,1.03)}70%{transform:translateY(0) scale(1.04,.96)}}
@keyframes tzc-jump{0%{transform:translateY(0) scale(1,1)}15%{transform:translateY(0) scale(1.08,.9)}45%{transform:translateY(calc(-20px*var(--tzc-amp))) scale(.95,1.06)}80%{transform:translateY(0) scale(1.06,.94)}100%{transform:translateY(0) scale(1,1)}}
@keyframes tzc-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(calc(-9px*var(--tzc-amp)))}75%{transform:translateY(0) scale(1.03,.97)}}
@keyframes tzc-together{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(calc(-14px*var(--tzc-amp))) rotate(-6deg)}60%{transform:translateY(calc(-14px*var(--tzc-amp))) rotate(6deg)}85%{transform:translateY(0) scale(1.05,.95)}}
@keyframes tzc-wiggle{0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}
@keyframes tzc-wave{from{transform:rotate(-120deg)}to{transform:rotate(-160deg)}}
@keyframes tzc-tap{from{transform:rotate(-8deg) translateY(0)}to{transform:rotate(-14deg) translateY(-2px)}}
@keyframes tzc-nod{0%,100%{transform:rotate(0)}50%{transform:rotate(6deg) translateY(2px)}}
@keyframes tzc-shake{0%,100%{transform:rotate(0)}25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}
@keyframes tzc-sway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}
@keyframes tzc-sweep{from{transform:translateX(-2px) rotate(-2deg)}to{transform:translateX(2px) rotate(2deg)}}
@keyframes tzc-broom{from{transform:rotate(-10deg)}to{transform:rotate(14deg)}}
@keyframes tzc-puff{0%{opacity:0;transform:translateX(0)}40%{opacity:1}100%{opacity:0;transform:translateX(-8px) translateY(-3px)}}
@keyframes tzc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(calc(-5px*var(--tzc-amp)))}}
@keyframes tzc-up{0%{transform:translateY(3px);opacity:.4}60%{transform:translateY(-3px);opacity:1}100%{transform:translateY(-5px);opacity:0}}
@keyframes tzc-tremble{0%,100%{transform:translateX(0)}25%{transform:translateX(-.8px)}75%{transform:translateX(.8px)}}
@keyframes tzc-throw{0%{transform:rotate(30deg)}45%{transform:rotate(-150deg)}100%{transform:rotate(-60deg)}}
@keyframes tzc-flyout{0%{transform:translate(-10px,10px) scale(.6);opacity:0}25%{opacity:1}100%{transform:translate(26px,-26px) scale(1);opacity:0}}
@keyframes tzc-rise{0%{transform:translateY(6px) scale(.6);opacity:0}30%{opacity:1}100%{transform:translateY(-16px) scale(1);opacity:0}}
@keyframes tzc-dot{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes tzc-rot{to{transform:rotate(360deg)}}
@keyframes tzc-spinx{0%{transform:scaleX(1)}50%{transform:scaleX(-1)}100%{transform:scaleX(1)}}
@keyframes tzc-pop{0%{transform:scale(.7);opacity:.3}50%{transform:scale(1.08);opacity:1}100%{transform:scale(.9);opacity:.6}}
@keyframes tzc-scan{0%,100%{transform:translate(0,0)}50%{transform:translate(-5px,3px)}}
@keyframes tzc-blinkp{50%{opacity:.35}}
@keyframes tzc-write{from{transform:rotate(-6deg)}to{transform:rotate(6deg) translateX(2px)}}
@keyframes tzc-drip{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(12px);opacity:0}}

/* sahnadagi joy: ilova ustida suzib yuradi, ekran almashganda «sakrab» o'tadi */
.tzc-stage{position:fixed;left:0;top:0;z-index:5;pointer-events:none;contain:layout style}
.tzc-actor{position:fixed;left:0;top:0;pointer-events:auto;cursor:pointer;touch-action:manipulation;will-change:transform;
  transition:transform calc(460ms/var(--tzc-k,1)) cubic-bezier(.34,1.15,.64,1),opacity .25s cubic-bezier(.23,1,.32,1);outline:none}
.tzc-actor .tzc{pointer-events:none}
.tzc-actor.tzc-gone{opacity:0;pointer-events:none;visibility:hidden;transition:opacity .18s,visibility 0s .18s}
.tzc-actor.tzc-peek{opacity:0;pointer-events:none}
.tzc-actor.tzc-flip .tzc-svg{transform:scaleX(-1)}
.tzc-actor:focus-visible{outline:2px solid var(--primary-color,#0A84FF);outline-offset:2px;border-radius:16px}
.tzc-peer .tzc-tag{position:absolute;left:50%;bottom:-4px;transform:translateX(-50%);font:600 9px/1.2 var(--font-regular,system-ui);white-space:nowrap;
  padding:1px 6px;border-radius:8px;background:var(--surface-color,#fff);color:var(--secondary-text-color,#707579);box-shadow:0 1px 3px rgba(0,0,0,.12);pointer-events:none;max-width:90px;overflow:hidden;text-overflow:ellipsis}
.tzc-link{position:fixed;left:0;top:0;height:2px;pointer-events:none;background:linear-gradient(90deg,transparent,var(--tzc-accent,#2DD4BF),transparent);opacity:0;transition:opacity .3s;transform-origin:0 50%}
.tzc-link.on{opacity:.75;animation:tzc-pulse 1.4s ease-in-out infinite}
@keyframes tzc-pulse{50%{opacity:.25}}

/* hissiyotlar va birgalikdagi harakatlar paneli */
.tzc-sheet{position:fixed;z-index:1000;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);max-width:420px;margin:0 auto;
  background:var(--surface-color,#fff);color:var(--primary-text-color,#000);border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.22);padding:14px 14px 10px;
  max-height:calc(100% - 16px - env(safe-area-inset-bottom,0px));overflow-y:auto;overscroll-behavior:contain;
  font-family:var(--font-regular,system-ui);transform:translateY(24px);opacity:0;transition:transform .4s cubic-bezier(.32,.72,0,1),opacity .2s cubic-bezier(.23,1,.32,1)}
.tzc-sheet.on{transform:none;opacity:1}
.tzc-sheet-back{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.18)}
.tzc-sheet .tzc-title{margin:0 4px 6px;font:700 17px var(--font-regular,system-ui)}
.tzc-guest{z-index:2}
.tzc-sheet h4{margin:2px 4px 8px;font-size:13px;font-weight:600;color:var(--secondary-text-color,#707579);text-transform:none}
.tzc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px;margin-bottom:8px}
.tzc-chip{display:flex;flex-direction:column;align-items:center;gap:1px;border:0;border-radius:14px;padding:6px 2px;background:var(--background-color,#f4f4f5);
  color:inherit;font:500 11px/1.2 var(--font-regular,system-ui);cursor:pointer;transition:transform .12s cubic-bezier(.23,1,.32,1)}
.tzc-chip:active{transform:scale(.97)}
.tzc-chip b{font-size:20px;line-height:1.1;font-weight:400}
.tzc-chip:active{transform:scale(.94)}
.tzc-chip[disabled]{opacity:.45}
.tzc-sheet .tzc-note{font-size:12px;color:var(--secondary-text-color,#707579);margin:-4px 4px 10px}
.tzc-sheet .tzc-row{display:flex;gap:6px;justify-content:space-between}
.tzc-sheet .tzc-row button{flex:1;border:0;border-radius:12px;padding:9px;background:transparent;color:var(--primary-color,#0A84FF);font:600 13px var(--font-regular,system-ui);cursor:pointer}

/* harakat darajalari */
.tzc-lite .tzc-squash{animation:none}
.tzc-lite .tzc-p *{animation-iteration-count:1!important}
.tzc-static *,.tzc-static{animation:none!important;transition-duration:.01ms!important}
.tzc-static.tzc-actor{transition:opacity .2s!important}
.tzc-paused *{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.tzc *{animation:none!important}.tzc-actor{transition:opacity .2s}}

/* o'z rasmidan Tozachi: yuz o'rniga hissiyot belgisi */
.tzc-badge{opacity:0;transform:scale(.9);transform-origin:100px 18px;transition:opacity .18s cubic-bezier(.23,1,.32,1),transform .25s cubic-bezier(.23,1,.32,1)}
.tzc-badge circle{fill:var(--surface-color,#fff);stroke:var(--tzc-accent);stroke-width:1.5}
.tzc-badge text{font-size:15px}
.tzc-badge.on{opacity:1;transform:none}
.tzc-has-img~.tzc-p,.tzc-has-img .tzc-p{transform-origin:100px 40px}
.tzc-name{width:100%;box-sizing:border-box;margin-top:6px;padding:10px 12px;border-radius:12px;border:1px solid var(--border-color,#dfe1e5);background:var(--surface-color,#fff);color:inherit;font:500 15px var(--font-regular,system-ui)}
.tzc-imgbox{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
/* qisqa xabar (yashirildi / o'chirildi + Qaytarish) */
.tzc-toast{position:fixed;z-index:1001;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);max-width:420px;margin:0 auto;display:flex;align-items:center;gap:10px;
  padding:12px 12px 12px 16px;border-radius:16px;background:#1F2328;color:#fff;font:500 14px/1.35 var(--font-regular,system-ui);box-shadow:0 8px 28px rgba(0,0,0,.25);
  opacity:0;transform:translateY(12px);transition:opacity .2s cubic-bezier(.23,1,.32,1),transform .3s cubic-bezier(.23,1,.32,1)}
.tzc-toast.on{opacity:1;transform:none}
.tzc-toast span{flex:1}
.tzc-toast button{border:0;background:none;color:#5EEAD4;font:700 14px var(--font-regular,system-ui);padding:6px 4px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.tzc-toast{transform:none}}
/* sozlamalar: tayyor Tozachilar va «Ko'proq sozlash» */
.tzc-presets{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px}
.tzc-preset{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px 6px;border:2px solid transparent;border-radius:16px;
  background:var(--background-color,#f4f4f5);color:inherit;font:500 12px var(--font-regular,system-ui);cursor:pointer;transition:transform .12s,border-color .15s}
.tzc-preset:active{transform:scale(.96)}
.tzc-preset.on{border-color:var(--primary-color,#0A84FF);background:color-mix(in srgb,var(--primary-color,#0A84FF) 8%,var(--background-color,#f4f4f5))}
.tz-pop button.tzc-sw{width:30px;height:30px;min-width:0;flex:none;padding:0!important;border-radius:50%!important;background:var(--c)!important;border:2px solid var(--border-color,#dfe1e5)!important}
.tz-pop button.tzc-preset{height:auto;min-width:0;width:auto;padding:8px 4px 6px!important;border-radius:16px!important;border:2px solid transparent!important;font:600 12px/1.2 var(--font-regular,system-ui)!important}
.tz-pop button.tzc-preset.on{border-color:var(--primary-color,#0A84FF)!important}
.tzc-preset .tzc{flex:none}
.tz-pop label.tzc-keep{display:flex;align-items:center;gap:8px;margin:8px 0}
.tzc-more{margin:6px 0 4px}
.tzc-more>summary{list-style:none;cursor:pointer;padding:12px 4px;font:600 14px var(--font-regular,system-ui);color:var(--primary-color,#0A84FF)}
.tzc-more>summary::-webkit-details-marker{display:none}
.tzc-more>summary::after{content:" ›";display:inline-block;transition:transform .2s}
.tzc-more[open]>summary::after{transform:rotate(90deg)}
/* sozlamalardagi namuna */
.tzc-preview{display:flex;justify-content:center;align-items:flex-end;height:196px;padding-bottom:22px;box-sizing:border-box;overflow:hidden;border-radius:18px;margin:6px 0 10px;
  background:radial-gradient(120% 90% at 50% 100%,color-mix(in srgb,var(--tzc-accent,#2DD4BF) 22%,transparent),transparent 70%),var(--background-color,#f4f4f5)}
.tzc-preview .tzc{--tzc-w:122px;pointer-events:auto;cursor:pointer}
.tzc-swatches{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px}
.tzc-sw{width:30px;height:30px;border-radius:50%;border:2px solid var(--border-color,#dfe1e5);cursor:pointer;padding:0;position:relative}
.tzc-sw.on{outline:2px solid var(--primary-color,#0A84FF);outline-offset:2px}
.tzc-test{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.tzc-test button{border:0;border-radius:10px;padding:6px 10px;background:var(--background-color,#f4f4f5);color:inherit;font:500 12px var(--font-regular,system-ui);cursor:pointer}
`;
