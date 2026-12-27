// Toza dizayn tizimi uslublari (ds.ts qo'yadi). Hammasi `html.tz-ds` ostida: o'chirilsa tweb'ning asl ko'rinishi qaytadi.
// Qoidalar:
//  - harakat faqat transform/opacity bilan (GPU, asosiy oqimni band qilmaydi), shisha faqat `tz-glass` bo'lsa;
//  - tweb'ning JS bilan vaqtlangan o'tishlari (sahifa surilishi, chat ochilishi) tweb'ning o'zidek qoladi: ular 200–250 ms,
//    tez boshlanadigan egri chiziq bilan surilish ko'zga ilinmay «sakrab» ochilardi;
//  - `body.animation-level-2` = tweb'da animatsiyalar to'liq (Reduce Motion yoki «energiya tejash»da bu klass yo'q);
//  - `tz-m-lite` = kuchsiz qurilma: blur, stagger, shimmer o'chadi.
// Vaqtlar ds-core.ts → MOTION bilan bir xil.
const FONT_FACES = [
  ['inter-latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
  ['inter-cyrillic', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],
  ['inter-cyrillic-ext', 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F']
].map(([f, r]) => `@font-face{font-family:"Toza Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url(assets/fonts/inter/${f}.woff2) format("woff2");unicode-range:${r}}`).join('\n');

const M = 'html.tz-ds:not(.tz-m-off) body.animation-level-2';        // to'liq harakat
const F = 'html.tz-ds.tz-m-full:not(.tz-m-off) body.animation-level-2'; // faqat kuchli qurilmada

export const DS_CSS = `
${FONT_FACES}
/* ---------------------------------------------------------------- tokenlar */
html.tz-ds{
--tz-d-press:120ms;--tz-d-micro:180ms;--tz-d-chat:300ms;--tz-d-sheet:360ms;--tz-d-page:380ms;
--tz-ease-out:cubic-bezier(.22,1,.36,1);--tz-ease-ios:cubic-bezier(.32,.72,0,1);--tz-ease-io:cubic-bezier(.65,0,.35,1);
--tz-spring:var(--tz-ease-out);--tz-spring-smooth:var(--tz-ease-ios);
--tz-r-sm:10px;--tz-r-md:14px;--tz-r-lg:20px;--tz-r-xl:28px;
--tz-sh-1:0 1px 2px rgba(0,0,0,.05),0 2px 10px rgba(0,0,0,.05);
--tz-sh-2:0 10px 30px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.06);
--tz-glass:color-mix(in srgb,var(--surface-color,#fff) 74%,transparent);
--tz-glass-strong:color-mix(in srgb,var(--surface-color,#fff) 86%,transparent);
--tz-glass-line:rgba(255,255,255,.55);
--tz-blur:saturate(180%) blur(22px);
--font-regular:-apple-system,BlinkMacSystemFont,"SF Pro Text","Toza Inter","Inter","Roboto","Segoe UI",apple color emoji,sans-serif;
--btn-menu-transition:.2s var(--tz-spring);
--popup-transition-function:var(--tz-ease-ios);
--popup-transition-time:.22s;
--chatlist-badge-transition-in:.22s var(--tz-spring);
--input-transition:var(--tz-d-micro) var(--tz-ease-out)}
html.tz-ds.night{--tz-glass-line:rgba(255,255,255,.07);--tz-sh-1:0 1px 2px rgba(0,0,0,.3);--tz-sh-2:0 12px 34px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.3)}
html.tz-ds body{-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
html.tz-ds :is(.sidebar-header .title,.popup-title,.profile-name,.tz-pop .tz-head b){letter-spacing:-.01em}

/* ---------------------------------------------------------------- bosish: scale .97 (100–150 ms) */
${M} :is(.btn-primary,.btn-icon,.btn-circle,.btn-corner,.tz-main,.tz-pop button,.tz-tabbar-btn,.tz-quick button,.tz-sw-act,.reaction,.popup-button,.btn-menu-item){transition:transform var(--tz-d-press) var(--tz-ease-out),background-color var(--tz-d-micro),color var(--tz-d-micro),opacity var(--tz-d-micro)}
${M} :is(.btn-primary,.btn-icon,.btn-circle,.btn-corner,.tz-main,.tz-pop button,.tz-quick button,.tz-sw-act,.popup-button):active{transform:scale(.97)}
${M} .btn-menu-item:active{transform:scale(.985)}
${M} .reaction:active{transform:scale(.9)}
${M} .chatlist-chat:active{transform:scale(.985)}
${M} .chatlist-chat{transition:transform var(--tz-d-press) var(--tz-ease-out)}

/* ---------------------------------------------------------------- kalit, belgi, radio, segment: prujina */
html.tz-ds .checkbox-field-toggle{--transition:var(--tz-d-micro) var(--tz-spring)}
${M} .checkbox-box-check{transition:transform var(--tz-d-micro) var(--tz-spring)}
${M} .radio-field-main:after{transition:transform var(--tz-d-micro) var(--tz-spring),opacity var(--tz-d-micro)}
${M} .tz-sw:after{transition:transform var(--tz-d-micro) var(--tz-spring)}
html.tz-ds .tz-seg{position:relative;isolation:isolate}
html.tz-ds .tz-seg .tz-seg-ind{position:absolute;z-index:-1;top:4px;bottom:4px;left:0;border-radius:11px;background:var(--btn,var(--primary-color));box-shadow:var(--tz-sh-1);transform:translateX(var(--x,0));width:var(--w,0);pointer-events:none}
${M} .tz-seg .tz-seg-ind{transition:transform var(--tz-d-chat) var(--tz-spring),width var(--tz-d-chat) var(--tz-spring)}
html.tz-ds .tz-pop .tz-seg.tz-seg-on button.on{background:transparent!important}

/* ---------------------------------------------------------------- shisha (Liquid Glass) */
html.tz-ds.tz-glass .tz-tabbar{background:var(--tz-glass);-webkit-backdrop-filter:var(--tz-blur);backdrop-filter:var(--tz-blur);box-shadow:var(--tz-sh-2),inset 0 0 0 .5px var(--tz-glass-line)}
html.tz-ds.tz-glass .btn-menu:not(.has-items-wrapper){--menu-background-color:var(--tz-glass-strong);--menu-backdrop-filter:var(--tz-blur);background-color:var(--tz-glass-strong);-webkit-backdrop-filter:var(--tz-blur);backdrop-filter:var(--tz-blur);box-shadow:var(--tz-sh-2),inset 0 0 0 .5px var(--tz-glass-line)}
html.tz-ds .btn-menu:not(.has-items-wrapper){border-radius:var(--tz-r-md)}
html.tz-ds.tz-glass .toast{background:color-mix(in srgb,#1c1c1e 72%,transparent);-webkit-backdrop-filter:var(--tz-blur);backdrop-filter:var(--tz-blur);border-radius:var(--tz-r-lg);box-shadow:var(--tz-sh-2)}
html.tz-ds.tz-glass :is(.tz-upd,.tz-island){background:var(--tz-glass-strong);-webkit-backdrop-filter:var(--tz-blur);backdrop-filter:var(--tz-blur)}
html.tz-ds.tz-glass .tz-back{-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
@media (pointer:coarse){html.tz-ds.tz-glass .btn-menu-overlay{background:rgba(0,0,0,.08);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
${M} .btn-menu-overlay{animation:tz-fade var(--tz-d-micro) ease-out both}}

/* ---------------------------------------------------------------- yumshoq soyalar va radiuslar */
html.tz-ds .tz-sec{box-shadow:var(--tz-sh-1);border-color:transparent}
html.tz-ds .tz-pop{box-shadow:var(--tz-sh-2)}
html.tz-ds .popup-container{box-shadow:var(--tz-sh-2)}

/* ---------------------------------------------------------------- pastki oyna (popup): 360 ms ochiladi, 220 ms yopiladi */
${M} .popup.active .popup-container{transition-duration:var(--tz-d-sheet);transition-timing-function:var(--tz-spring-smooth)}
${M} .tz-back .tz-pop{animation:tz-sheet var(--tz-d-sheet) var(--tz-spring-smooth) both}
@media (max-width:600px){html.tz-ds .tz-back{align-items:flex-end;padding:0}
html.tz-ds .tz-back .tz-pop{border-radius:28px 28px 0 0;max-height:94vh;padding-bottom:calc(14px + env(safe-area-inset-bottom,0px))}
html.tz-ds .tz-back .tz-pop:before{content:"";display:block;width:36px;height:5px;border-radius:3px;background:var(--secondary-color,#c7c7cc);margin:8px auto 0!important;opacity:.7}}

/* ---------------------------------------------------------------- menyu: blur + scale (prujina) */
${M} .btn-menu:not(.has-items-wrapper){transform-origin:var(--transform-origin-x) var(--transform-origin-y)}

/* ---------------------------------------------------------------- pastki panel: suzuvchi indikator */
html.tz-ds .tz-tabbar{isolation:isolate}
html.tz-ds .tz-tabbar-ind{position:absolute;z-index:-1;top:4px;bottom:4px;left:0;border-radius:27px;background:color-mix(in srgb,var(--primary-color) 15%,transparent);transform:translateX(var(--x,0));width:var(--w,0);pointer-events:none}
html.tz-ds .tz-tabbar.tz-ind .tz-tabbar-btn.on{background:none}
${M} .tz-tabbar-ind{transition:transform var(--tz-d-page) var(--tz-spring),width var(--tz-d-page) var(--tz-spring)}
${M} .tz-tabbar-btn.tz-hop .tz-tabbar-ic{animation:tz-hop var(--tz-d-chat) var(--tz-spring)}
${M} .tz-tabbar-btn>span:last-child{transition:color var(--tz-d-micro)}

/* ---------------------------------------------------------------- chat va xabarlar */
${M} .bubble.tz-out-new .bubble-content-wrapper{animation:tz-send var(--tz-d-chat) var(--tz-ease-out) both;transform-origin:100% 100%}
${M} .bubble.tz-tick .time-sending-status{animation:tz-tick var(--tz-d-micro) var(--tz-spring)}
${M} .peer-typing-text-dot{animation:tz-typing 1.2s var(--tz-ease-io) infinite!important;animation-delay:.15s!important}
${M} .peer-typing-text-dot-first{animation-delay:0s!important}
${M} .peer-typing-text-dot-last{animation-delay:.3s!important}
${M} .dialog-subtitle-badge.tz-bump{animation:tz-bump var(--tz-d-micro) var(--tz-spring)}
${M} .chatlist-chat.tz-flash{animation:tz-flash .9s ease-out both}
${M} .chatlist-chat .avatar.is-online:after{animation:tz-pop-in var(--tz-d-micro) var(--tz-spring) both}
${M} .tz-chat-in{animation:tz-chat-in var(--tz-d-chat) var(--tz-ease-out) both}

/* ---------------------------------------------------------------- qidiruv */
html.tz-ds .input-search-input{transition:box-shadow var(--tz-d-micro) var(--tz-ease-out),background-color var(--tz-d-micro)}
html.tz-ds .input-search-input:focus{box-shadow:0 0 0 3px color-mix(in srgb,var(--primary-color) 18%,transparent)}
${F} .search-group .chatlist-chat{animation:tz-rise 260ms var(--tz-ease-out) both}
${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `${F} .search-group .chatlist-chat:nth-child(${i}){animation-delay:${(i - 1) * 28}ms}`).join('\n')}

/* ---------------------------------------------------------------- profil */
${F} :is(.profile-name,.profile-subtitle){animation:tz-rise var(--tz-d-chat) var(--tz-ease-out) both}
${F} .profile-subtitle{animation-delay:40ms}
${F} .profile-content .sidebar-left-section{animation:tz-fade var(--tz-d-chat) ease-out 60ms both}

/* ---------------------------------------------------------------- bildirishnomalar */
${M} .toast{transform:translateY(10px) scale(.96);transition:opacity var(--tz-d-micro) ease-out,transform var(--tz-d-chat) var(--tz-spring)}
${M} .toast.is-visible{transform:none}
html.tz-ds .tz-island{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:99997;transform:translate(-50%,0);display:flex;align-items:center;gap:8px;height:34px;padding:0 14px 0 10px;border-radius:17px;background:var(--surface-color);color:var(--primary-text-color);box-shadow:var(--tz-sh-2),inset 0 0 0 .5px var(--tz-glass-line);font:600 13px/1 var(--font-regular);pointer-events:none;white-space:nowrap}
body.is-left-column-shown .tz-island{visibility:hidden}
html.tz-ds .tz-island[hidden]{display:flex;opacity:0;transform:translate(-50%,-16px) scale(.9)}
${M} .tz-island{transition:opacity var(--tz-d-micro) ease-out,transform var(--tz-d-chat) var(--tz-spring)}
html.tz-ds .tz-island-spin{width:14px;height:14px;border-radius:50%;border:2px solid color-mix(in srgb,var(--primary-color) 25%,transparent);border-top-color:var(--primary-color);animation:tz-spin .8s linear infinite}
html.tz-ds .tz-island.ok .tz-island-spin{border-color:var(--green-color);animation:none;background:var(--green-color);box-shadow:inset 0 0 0 3px var(--surface-color)}
html.tz-ds .tz-island.err .tz-island-spin{border-color:var(--danger-color);animation:none}
html.tz-ds .tz-flash-ok{animation:tz-ok .5s var(--tz-ease-out)}
html.tz-ds .tz-flash-err{animation:tz-shake .32s var(--tz-ease-io)}

/* ---------------------------------------------------------------- chatni surish: arxiv / o'chirish */
html.tz-ds.tz-swipe .chatlist-chat{touch-action:pan-y}
html.tz-ds .tz-sw-host{position:relative;overflow:hidden}
html.tz-ds .tz-sw-acts{position:absolute;inset-block:0;inset-inline-end:0;display:flex;z-index:0;pointer-events:none}
html.tz-ds .tz-sw-acts.open{pointer-events:auto}
html.tz-ds .tz-sw-act{width:76px;border:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;font:600 12px/1 var(--font-regular);cursor:pointer;-webkit-tap-highlight-color:transparent}
html.tz-ds .tz-sw-act.arc{background:#8E8E93}
html.tz-ds .tz-sw-act.del{background:var(--danger-color,#ff3b30)}
html.tz-ds .tz-sw-acts.full .tz-sw-act.arc{flex:1}
html.tz-ds .tz-sw-acts.full .tz-sw-act.del{width:0;overflow:hidden}
${M} .tz-sw-act{transition:width var(--tz-d-micro) var(--tz-ease-out),flex var(--tz-d-micro)}
html.tz-ds .chatlist-chat.tz-sw-row{position:relative;z-index:1;background:var(--surface-color)}
html.tz-ds .chatlist-chat.tz-sw-anim{transition:transform var(--tz-d-chat) var(--tz-spring)!important}

/* ---------------------------------------------------------------- tortib yangilash */
html.tz-ds .tz-ptr{position:absolute;left:50%;top:6px;z-index:6;width:36px;height:36px;margin-left:-18px;border-radius:50%;display:grid;place-items:center;background:var(--surface-color);box-shadow:var(--tz-sh-2);color:var(--primary-color);pointer-events:none;opacity:0;transform:translateY(-40px)}
html.tz-ds .tz-ptr svg{transition:transform var(--tz-d-micro)}
html.tz-ds .tz-ptr.ready svg{transform:rotate(180deg)}
html.tz-ds .tz-ptr.busy svg{animation:tz-spin .8s linear infinite}
html.tz-ds .tz-ptr.back{transition:transform var(--tz-d-chat) var(--tz-spring),opacity var(--tz-d-micro)}

/* ---------------------------------------------------------------- skelet (shimmer) */
html.tz-ds .tz-skel{position:relative;overflow:hidden;background:color-mix(in srgb,var(--secondary-text-color) 14%,transparent);border-radius:8px;min-height:12px}
${F} .tz-skel:after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--surface-color) 55%,transparent),transparent);animation:tz-shimmer 1.3s ease-in-out infinite}

/* ---------------------------------------------------------------- kuchsiz qurilma: og'ir effektlar yo'q */
html.tz-ds.tz-m-lite :is(.tz-tabbar,.btn-menu,.toast,.tz-upd,.tz-island,.tz-back,.btn-menu-overlay){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html.tz-ds.tz-m-lite .tz-tabbar{background:var(--surface-color)}

/* ---------------------------------------------------------------- fx.ts: chang bo'lib sochilish, ovoz yuborish/bekor qilish */
html.tz-ds .tz-fx-canvas{position:fixed;inset:0;width:100vw;height:100vh;z-index:99996;pointer-events:none}
html.tz-ds.tz-m-full .tz-dusting.bubble,html.tz-ds.tz-m-full .tz-dusting :is(.bubble-content-wrapper,.bubble){filter:url(#tz-dust-f)}
html.tz-ds .chatlist-chat.tz-dusting{visibility:hidden}
html.tz-ds .tz-fx-ring{position:fixed;width:52px;height:52px;border-radius:50%;border:2px solid var(--primary-color);pointer-events:none;z-index:99996}
html.tz-ds .tz-fx-pill{position:fixed;display:flex;align-items:center;gap:2px;height:30px;padding:0 10px;border-radius:15px;background:var(--primary-color);box-shadow:0 6px 18px color-mix(in srgb,var(--primary-color) 45%,transparent);pointer-events:none;z-index:99996}
html.tz-ds .tz-fx-pill i{display:block;width:3px;border-radius:2px;background:#fff;opacity:.9}
html.tz-ds .tz-fx-bin{position:fixed;width:0;height:0;pointer-events:none;z-index:99996}
html.tz-ds .tz-fx-mic{position:absolute;left:0;top:0;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--danger-color,#ff3b30);color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.2)}
html.tz-ds .tz-fx-can{position:absolute;left:0;top:0;width:26px;height:30px}
html.tz-ds .tz-fx-body{position:absolute;left:3px;right:3px;top:7px;bottom:0;border-radius:3px 3px 6px 6px;background:var(--secondary-text-color,#8e8e93);background-image:repeating-linear-gradient(90deg,transparent 0 5px,rgba(255,255,255,.35) 5px 6px)}
html.tz-ds .tz-fx-lid{position:absolute;left:0;right:0;top:2px;height:4px;border-radius:2px;background:var(--secondary-text-color,#8e8e93);transform-origin:0 100%}
html.tz-ds .tz-fx-lid:before{content:"";position:absolute;left:9px;top:-3px;width:8px;height:3px;border-radius:2px 2px 0 0;background:inherit}

@keyframes tz-fade{from{opacity:0}to{opacity:1}}
@keyframes tz-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes tz-sheet{from{opacity:.4;transform:translateY(40px)}to{opacity:1;transform:none}}
@keyframes tz-send{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}
@keyframes tz-chat-in{from{opacity:.6;transform:scale(.985)}to{opacity:1;transform:none}}
@keyframes tz-tick{0%{transform:scale(.6)}100%{transform:none}}
@keyframes tz-typing{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-3px);opacity:1}}
@keyframes tz-bump{0%{transform:scale(1)}40%{transform:scale(1.22)}100%{transform:scale(1)}}
@keyframes tz-flash{from{box-shadow:inset 0 0 0 100vmax color-mix(in srgb,var(--primary-color) 10%,transparent)}to{box-shadow:inset 0 0 0 100vmax transparent}}
@keyframes tz-pop-in{from{transform:scale(0)}to{transform:none}}
@keyframes tz-hop{0%{transform:scale(1)}35%{transform:scale(.86)}100%{transform:scale(1)}}
@keyframes tz-spin{to{transform:rotate(360deg)}}
@keyframes tz-shimmer{to{transform:translateX(100%)}}
@keyframes tz-ok{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--green-color) 45%,transparent)}100%{box-shadow:0 0 0 12px transparent}}
@keyframes tz-shake{0%,100%{transform:none}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
`;
