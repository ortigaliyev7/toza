// Brauzerning nutqni tanish xizmati (Web Speech) o'rniga soxtasi. Toza kodidan OLDIN yuklanadi (u SR'ni yuklanishda o'qiydi).
// Sinov `window.__SR_MODE` ni oldindan qo'yadi (page.addInitScript):
//   'text'   — gapni matnga aylantiradi (oraliq «salom», keyin yakuniy «salom dunyo»)
//   'error'  — «Mikrofon band» (audio-capture) xatosi: Android'da bo'lgan holat
//   'silent' — hech narsa bermaydi (xizmat jim qoladi)
//   'none'   — brauzerda nutqni tanish umuman yo'q
(() => {
  const mode = window.__SR_MODE || 'text';
  const S = window.__sr = {starts: 0, stops: 0, withTrack: 0, mode};
  if(mode === 'none') { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
  const res = (text, isFinal) => Object.assign([{transcript: text, confidence: 0.9}], {isFinal});
  class FakeSR {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.timers = []; }
    start(track) {
      S.starts++; if(track) S.withTrack++;
      const later = (ms, fn) => this.timers.push(setTimeout(fn, ms));
      if(mode === 'text') {
        later(300, () => this.onresult?.({resultIndex: 0, results: [res('salom', false)]}));
        later(700, () => this.onresult?.({resultIndex: 0, results: [res('salom dunyo', true)]}));
      } else if(mode === 'error') {
        later(300, () => { this.onerror?.({error: 'audio-capture'}); this.onend?.(); });
      }
    }
    stop() { S.stops++; this.timers.forEach(clearTimeout); setTimeout(() => this.onend?.(), 10); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
})();
