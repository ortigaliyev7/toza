// Sinov sahifasi: Toza'ning haqiqiy kodi (overlay/src/lib/toza) + tweb o'rnida juda kichik soxta chat.
// tweb'ning ChatRecording'i qiladigan ishni takrorlaydi: mikrofonni oladi va tozaRecStart(source) / tozaRecStop() ni chaqiradi
// (patches/0007 dagi joylar). Sinovlar `window.__tz` orqali boshqaradi va natijani o'qiydi.
import {tozaRecStart, tozaRecStop, startDictation, liveNeedsModel, liveAvailable} from '../../../overlay/src/lib/toza/dict';
import {startHoldRecord} from '../../../overlay/src/lib/toza/holdrec';
import {startCallBoost} from '../../../overlay/src/lib/toza/calls';
import {tozaTranscribe} from '../../../overlay/src/lib/toza/stt';
import {tozaTranslateLocal, localTranslateSupported} from '../../../overlay/src/lib/toza/translate';
import callsController from './stubs/callsController';
import CALL_STATE from './stubs/callState';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const log: [string, any?][] = [];
const field = $('.input-message-input'), btnSend = $('.btn-send'), chatEl = $('.chat'), bubbles = $('.bubbles');
const bubble = (text: string, out = true) => { const b = document.createElement('div'); b.className = 'bubble' + (out ? ' out' : ''); b.textContent = text; bubbles.append(b); bubbles.scrollTop = 1e6; return b; };

// ---------------------------------------------------------------- ovoz yozish (tweb ChatRecording o'rnida)
let rec: {stream: MediaStream; ctx: AudioContext; t0: number; timer: number} | null = null;
let media: 'voice' | 'video' = 'voice';
async function startRecording() {
  if(rec || rc.active) return;
  rc.active = true; input.recording = true;
  log.push(['rec-start']);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true});
    const ctx = new AudioContext();
    await ctx.resume().catch((): void => undefined);
    const source = ctx.createMediaStreamSource(stream);
    rec = {stream, ctx, t0: Date.now(), timer: 0};
    chatEl.classList.add('rec'); btnSend.classList.add('recording'); btnSend.textContent = '➤';
    const timer = $('.rec-timer');
    rec.timer = window.setInterval(() => { const s = Math.floor((Date.now() - rec!.t0) / 1000); timer.textContent = `● ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 250);
    tozaRecStart(source);                                  // patches/0007: tweb shu yerda chaqiradi
  } catch(e: any) {
    log.push(['rec-error', String(e?.message || e)]);
    rc.active = false; input.recording = false;
  }
}
function stopRecording(send: boolean) {
  if(!rc.active) return;
  rc.active = false; input.recording = false;
  tozaRecStop();                                           // patches/0007: yozish tugaganda
  if(rec) {
    clearInterval(rec.timer);
    rec.stream.getTracks().forEach((t) => t.stop());
    rec.ctx.close().catch((): void => undefined);
    const sec = Math.max(1, Math.round((Date.now() - rec.t0) / 1000));
    if(send) { bubble(`🎤 Ovozli xabar · 0:${String(sec).padStart(2, '0')}`); log.push(['voice-sent', sec]); } else log.push(['rec-cancel']);
  }
  rec = null;
  chatEl.classList.remove('rec'); btnSend.classList.remove('recording'); btnSend.textContent = '🎤';
}
const rc = {
  active: false,
  hasAnyRecorder: () => true,
  startActive: () => { void startRecording(); },
  handleSendButtonClick: () => stopRecording(true),
  onCancelRecordClick: () => { log.push(['cancel-click']); stopRecording(false); },
  canSwitchRecordingMode: () => true,
  setRecordingMediaType: (t: 'voice' | 'video') => { media = t; btnSend.textContent = t === 'video' ? '⏺' : '🎤'; input.sendBtnIcon = t === 'video' ? 'record-video' : 'record'; log.push(['mode', t]); },
  getActiveRecordingMediaType: () => media
};
const input: any = {
  btnSend,
  btnToggleEmoticons: $('.btn-emoticons'),
  messageInput: field,
  recording: false,
  sendBtnIcon: 'record',
  recordingController: rc,
  isInputEmpty: () => !field.textContent!.trim(),
  insertAtCaret: (t: string) => { field.textContent += t; log.push(['insert', t]); },
  sendMessage: () => { const t = field.textContent!.trim(); if(!t) return; bubble(t); log.push(['send', t]); field.textContent = ''; }
};
// Kompyuterda: tugmani bosish — yozish boshlanadi/yuboriladi (telefonda buni holdrec.ts bosib turish bilan qiladi)
btnSend.addEventListener('click', () => { if(rc.active) stopRecording(true); else void startRecording(); });

// ---------------------------------------------------------------- kelgan ovozli xabar (matnga aylantirish)
function voiceBlob(): Blob {
  // 1,2 soniyalik 16 kHz WAV: «gap» o'rnida o'zgaruvchan ton
  const rate = 16000, n = rate * 1.2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o: number, s: string) => { for(let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for(let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i / rate * 2 * Math.PI * (180 + 60 * Math.sin(i / 800))) * 9000, true);
  return new Blob([buf], {type: 'audio/wav'});
}
function incomingVoice() {
  const b = bubble('🎤 Ovozli xabar · 0:01', false);
  const btn = document.createElement('button'); btn.className = 'btn-icon tr-btn'; btn.textContent = '→A'; btn.setAttribute('aria-label', 'Matnga aylantirish');
  const out = document.createElement('span'); out.className = 'tr';
  b.append(btn, out);
  const message = {mid: 101, peerId: 7, media: {document: {type: 'voice'}}};
  btn.addEventListener('click', () => { const own = tozaTranscribe(message, () => log.push(['tr-reset'])); log.push(['tr-click', own]); });
  return out;
}
import('./stubs/rootScope').then(({default: rootScope}) => rootScope.addEventListener('message_transcribed', (d: any) => {
  const out = document.querySelector<HTMLElement>('.bubble .tr'); if(out) out.textContent = d.pending ? '…' : d.text;
}));

// ---------------------------------------------------------------- qo'ng'iroq (tweb CallInstance o'rnida)
type Net = {rtt: number; kbps: number; loss?: number; flipFails?: boolean};
function startCall(net: Net = {rtt: 0.06, kbps: 2500}) {
  const pop = $('.popup-call'); pop.classList.add('active');
  // suhbatdosh videosi: kanvasdagi harakatlanuvchi rasm
  const cv = document.createElement('canvas'); cv.width = 360; cv.height = 640;
  const g = cv.getContext('2d')!; let f = 0;
  const draw = () => { f++; const gr = g.createLinearGradient(0, 0, 360, 640); gr.addColorStop(0, '#134e4a'); gr.addColorStop(1, '#1e293b'); g.fillStyle = gr; g.fillRect(0, 0, 360, 640);
    g.fillStyle = '#5eead4'; g.beginPath(); g.arc(180 + Math.sin(f / 20) * 40, 300, 70, 0, 7); g.fill(); if(pop.classList.contains('active')) requestAnimationFrame(draw); };
  draw();
  const remote = $<HTMLVideoElement>('.popup-call video'); remote.srcObject = cv.captureStream(15); void remote.play().catch((): void => undefined);
  let frames = 0;
  const call: any = {
    isGroupCall: false, isSharingVideo: false, connectionState: CALL_STATE.CONNECTED, net,
    toggleVideoSharing: async() => { call.isSharingVideo = !call.isSharingVideo; log.push(['video-toggle', call.isSharingVideo]); },
    // patches/0005: CallInstance.switchCameraInput (mantig'i call-cam.ts, tests/net.test.mjs)
    switchCameraInput: async() => { await new Promise((r) => setTimeout(r, 200)); log.push(['flip']); if(net.flipFails) throw new Error('kamera band'); },
    p2p: {
      senders: {video: undefined},
      remoteMediaState: {videoState: 'active'},
      connection: {getStats: async() => {
        frames += 15;
        return new Map<string, any>([
          ['T', {type: 'transport', selectedCandidatePairId: 'P'}],
          ['P', {type: 'candidate-pair', id: 'P', currentRoundTripTime: call.net.rtt, availableOutgoingBitrate: call.net.kbps * 1000}],
          ['V', {type: 'inbound-rtp', kind: 'video', framesDecoded: frames, packetsLost: 0, packetsReceived: frames * 4}],
          ['R', {type: 'remote-inbound-rtp', kind: 'audio', fractionLost: (call.net.loss || 0) / 100}]
        ]);
      }}
    }
  };
  (callsController as any).emitInstance(call);
  return call;
}

(window as any).__tz = {
  appImManager: {chat: {input}},
  log, input, voiceBlob, incomingVoice, startCall, CLOSED: CALL_STATE.CLOSED,
  liveNeedsModel,
  tozaTranslateLocal, localTranslateSupported, // patches/0008: Telegram tarjima qilmasa, translatableMessage.ts shuni chaqiradi
  liveAvailable,
  ready: true
};
startDictation();
startHoldRecord();
startCallBoost();
