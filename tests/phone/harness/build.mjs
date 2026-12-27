// Toza kodini (overlay/src/lib/toza) tweb'siz, bitta faylga yig'adi: tweb modullari o'rniga stubs/ dagi soxtalari qo'yiladi.
// Natija: harness/out/app.js. serve.mjs har ishga tushganda shuni chaqiradi.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const STUBS = {
  '@lib/solidjs/hotReloadGuardProvider': 'hotReloadGuard.ts',
  '@lib/rootScope': 'rootScope.ts',
  '@lib/appDownloadManager': 'appDownloadManager.ts',
  '@lib/calls/callsController': 'callsController.ts',
  '@lib/calls/callState': 'callState.ts',
  '@helpers/middleware': 'middleware.ts',
  '@helpers/themeController': 'themeController.ts',
  '@components/popups/deleteDialog': 'deleteDialog.ts',
  '@lib/dictation/messageTranscription': 'dictation.ts',
  '@lib/dictation/dictationEngine': 'dictation.ts',
  '@lib/accounts/accountController': 'accounts.ts',
  '@lib/accounts/getCurrentAccount': 'accounts.ts',
  '@lib/getProxiedManagers': 'accounts.ts',
  '@stores/appSettings': 'appSettings.ts',
  '@helpers/dom/installPrompt': 'installPrompt.ts',
  'solid-js/store': 'solidStore.ts'
};
const tweb = {
  name: 'tweb-stubs',
  setup(b) {
    b.onResolve({filter: /^(@(lib|helpers|components|environment|config|stores)\/|solid-js\/store$)/}, (a) => {
      const f = STUBS[a.path];
      if(!f) return {errors: [{text: `Sinov uchun soxtasi yo'q: ${a.path} (${path.relative(here, a.importer)}). tests/phone/harness/stubs/ ga qo'shing va build.mjs dagi STUBS ga yozing.`}]};
      return {path: path.join(here, 'stubs', f)};
    });
  }
};

export async function buildHarness() {
  await build({
    entryPoints: [path.join(here, 'entry.ts'), path.join(here, 'ds-entry.ts'), path.join(here, 'feed-entry.ts'), path.join(here, 'speed.ts'), path.join(here, 'mascot-entry.ts'), path.join(here, 'qulay-entry.ts'), path.join(here, 'vidload-entry.ts'), path.join(here, 'guard-entry.ts'), path.join(here, 'net-entry.ts')],
    bundle: true,
    format: 'esm',
    splitting: true,                       // dict.ts → import('./stt-ui') alohida bo'lak bo'lib qoladi (asl ilovadagidek)
    outdir: path.join(here, 'out'),
    target: 'es2020',
    sourcemap: 'inline',
    logLevel: 'warning',
    plugins: [tweb]
  });
  // tez ochilish nusxasi (overlay/toza-snap.html) index.html ga inline qo'yiladi: sinov sahifasi uni alohida fayl qilib oladi
  const snap = fs.readFileSync(path.resolve(here, '../../../overlay/toza-snap.html'), 'utf8');
  const m = /<script>([\s\S]*?)<\/script>/.exec(snap);
  fs.writeFileSync(path.join(here, 'out', 'snap.js'), m ? m[1] : '');
}

if(import.meta.url === `file://${process.argv[1]}`) await buildHarness();
