// Chat tarjimasi: Telegram rad etsa, shu qurilmadagi bepul tarjimon (translate.ts) ishlaydi (patches/0008).
import {test, expect} from './helpers';

// Brauzer tarjimoni (Chrome'dagi Translator/LanguageDetector API) soxtasi: internet kerak emas
const FAKE = () => {
  const w = window as any;
  w.__trCalls = [];
  w.LanguageDetector = {
    availability: async() => 'available',
    create: async() => ({detect: async(t: string) => [{detectedLanguage: /[а-я]/i.test(t) ? 'ru' : 'en', confidence: 0.9}]})
  };
  w.Translator = {
    availability: async({sourceLanguage}: any) => sourceLanguage === 'ja' ? 'unavailable' : 'available',
    create: async({sourceLanguage, targetLanguage}: any) => ({
      translate: async(t: string) => { w.__trCalls.push([sourceLanguage, targetLanguage]); return `[${targetLanguage}] ${t}`; }
    })
  };
};

test('tarjima: Telegram rad etsa, qurilmaning o\'zida tarjima qilinadi', async({tz}) => {
  await tz.evaluate(FAKE);
  const r = await tz.evaluate(async() => {
    const t = (window as any).__tz.tozaTranslateLocal;
    return {
      ru: await t('Привет, как дела?', 'uz'),
      en: await t('Hello there', 'uz-UZ', 'en'),
      same: await t('Hello', 'en'),
      empty: await t('   ', 'uz'),
      calls: (window as any).__trCalls
    };
  });
  expect(r.ru).toBe('[uz] Привет, как дела?');
  expect(r.en).toBe('[uz] Hello there');
  expect(r.same).toBeNull();                 // bir xil til: tarjima qilinmaydi
  expect(r.empty).toBeNull();
  expect(r.calls).toEqual([['ru', 'uz'], ['en', 'uz']]);
});

test('tarjima: brauzerda tarjimon bo\'lmasa, asl matn qoladi (xato yo\'q)', async({tz}) => {
  const r = await tz.evaluate(async() => {
    const w = window as any;
    delete w.Translator; delete w.LanguageDetector;
    return {ok: w.__tz.localTranslateSupported(), out: await w.__tz.tozaTranslateLocal('Привет', 'uz', 'ru')};
  });
  expect(r.ok).toBe(false);
  expect(r.out).toBeNull();
});
