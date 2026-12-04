// Toza: chat tarjimasi uchun bepul zaxira yo'l.
// Asosiy yo'l Telegram'ning o'zi (messages.translateText): Toza butun chatni tarjima qilishni Premium'siz ham yoqadi (patches/0008).
// Telegram rad etsa (TRANSLATE_REQ_QUOTA_EXCEEDED, TRANSLATIONS_DISABLED, FLOOD_WAIT…), matn shu qurilmaning o'zida tarjima qilinadi:
// brauzerning ichki tarjimoni (Chrome'dagi Translator API). Pul ham, kalit ham kerak emas, matn hech qayerga yuborilmaydi.
// Brauzerda bu imkoniyat bo'lmasa — asl matn qoladi (oldingidek).

type TranslatorLike = {translate(text: string): Promise<string>};
type TranslatorApi = {
  availability(o: {sourceLanguage: string, targetLanguage: string}): Promise<string>,
  create(o: {sourceLanguage: string, targetLanguage: string}): Promise<TranslatorLike>
};
type DetectorApi = {
  availability(): Promise<string>,
  create(): Promise<{detect(text: string): Promise<Array<{detectedLanguage: string, confidence: number}>>}>
};

const translators = new Map<string, Promise<TranslatorLike | null>>();
let detector: Promise<{detect(text: string): Promise<Array<{detectedLanguage: string, confidence: number}>>} | null>;

function api(): TranslatorApi | undefined {
  return (globalThis as any).Translator;
}

/** Shu qurilmada tarjima qilish mumkinmi (brauzerda tarjimon bormi). */
export function localTranslateSupported(): boolean {
  return !!api();
}

/** Til kodini tarjimon tushunadigan ko'rinishga: «pt-br» → «pt», «zh-hans» → «zh». */
export function normLang(code?: string): string {
  return (code || '').toLowerCase().split(/[-_]/)[0];
}

async function detect(text: string): Promise<string | undefined> {
  const D: DetectorApi = (globalThis as any).LanguageDetector;
  if(!D) return;
  detector ??= D.availability().then((a) => a === 'unavailable' ? null : D.create()).catch((): null => null);
  const d = await detector;
  if(!d) return;
  try {
    const [best] = await d.detect(text);
    return best && best.confidence > 0.5 && best.detectedLanguage !== 'und' ? best.detectedLanguage : undefined;
  } catch(e) {
    return;
  }
}

function translator(from: string, to: string): Promise<TranslatorLike | null> {
  const key = from + '>' + to;
  let p = translators.get(key);
  if(!p) {
    const T = api();
    p = !T ? Promise.resolve(null) : T.availability({sourceLanguage: from, targetLanguage: to})
    .then((a) => a === 'unavailable' ? null : T.create({sourceLanguage: from, targetLanguage: to}))
    .catch((): null => null);
    translators.set(key, p);
    // yuklab bo'lmagan bo'lsa (masalan, model foydalanuvchi bosishini kutyapti), keyinroq qayta urinib ko'ramiz
    p.then((t) => { if(!t) setTimeout(() => translators.delete(key), 60000); });
  }
  return p;
}

/**
 * Matnni shu qurilmada tarjima qiladi. Bo'lmasa null.
 * @param hint chat tili (tweb aniqlagani), brauzer o'zi aniqlay olmasa ishlatiladi
 */
export async function tozaTranslateLocal(text: string, to: string, hint?: string): Promise<string | null> {
  if(!text || !text.trim() || !api()) return null;
  const target = normLang(to);
  const source = normLang(await detect(text) || hint);
  if(!source || !target || source === target) return null;
  const t = await translator(source, target);
  if(!t) return null;
  try {
    const out = await t.translate(text);
    return out && out.trim() ? out : null;
  } catch(e) {
    return null;
  }
}
