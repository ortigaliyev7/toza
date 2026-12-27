// Qo'ng'iroqda old/orqa kamerani almashtirish mantig'i (importsiz: callInstance.ts chaqiradi, patches/0005; testlar: tests/net.test.mjs).
// Ko'p telefonlar bir vaqtda faqat bitta kamerani ochadi: ikkinchisi ochilmasa, avval hozirgisini bo'shatib qayta urinamiz,
// baribir bo'lmasa — oldingi kamerani qaytaramiz (suhbatdosh qora ekran ko'rib qolmasin).
export type Facing = 'user' | 'environment';
export type CamTarget = {facing: Facing; deviceId?: string};

/** Trek qaysi tomonga qaragan. Kompyuter kameralari buni bildirmaydi: undefined. */
export function facingOf(track: MediaStreamTrack): Facing | undefined {
  let f: string | undefined;
  try { f = track.getSettings?.().facingMode; } catch{ /* eski Safari */ }
  if(!f) try { f = (track.getCapabilities?.() as any)?.facingMode?.[0]; } catch{ /* qo'llab-quvvatlanmaydi */ }
  if(!f) f = /\b(back|rear)\b/i.test(track.label || '') ? 'environment' : /\bfront\b/i.test(track.label || '') ? 'user' : undefined;
  return f === 'environment' ? 'environment' : f === 'user' ? 'user' : undefined;
}

/** Keyingi kamera: telefonda qarama-qarshi tomon, kompyuterda (tomoni noma'lum) ro'yxatdagi keyingi qurilma. Bitta kamera bo'lsa — null. */
export function nextCamera(facing: Facing | undefined, currentId: string | undefined, cameraIds: string[]): CamTarget | null {
  if(facing) return {facing: facing === 'environment' ? 'user' : 'environment'};
  const ids = cameraIds.filter(Boolean);
  if(!ids.length) return {facing: 'environment'};                          // ro'yxat yopiq: telefon deb sinab ko'ramiz
  if(ids.length < 2) return null;
  return {facing: 'user', deviceId: ids[(ids.indexOf(currentId || '') + 1) % ids.length]};
}

/** Boshqa kamerani ochadi. Qaytaradi: yangi oqim va uning tomoni; almashtirib bo'lmasa va oldingisi ham yopilgan bo'lsa — xato. */
export async function tozaFlipCamera(track: MediaStreamTrack, open: (t: CamTarget) => Promise<MediaStream>): Promise<{stream: MediaStream; facing: Facing} | null> {
  const facing = facingOf(track);
  let id: string | undefined, ids: string[] = [];
  try { id = track.getSettings?.().deviceId; } catch{ /* noma'lum */ }
  try { ids = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId); } catch{ /* ro'yxat yopiq */ }
  const target = nextCamera(facing, id, ids);
  if(!target) return null;
  try {
    return {stream: await open(target), facing: target.facing};
  } catch{ /* kamera band: hozirgisini bo'shatib qayta urinamiz */ }
  track.stop();
  try {
    return {stream: await open(target), facing: target.facing};
  } catch{
    const back = facing || 'user';
    return {stream: await open({facing: back, ...(facing ? {} : {deviceId: id})}), facing: back};
  }
}
