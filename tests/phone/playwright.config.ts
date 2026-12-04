// Toza telefon sinovlari: bir xil sinovlar 4 ta qurilmada ishlaydi.
//   android      — Android telefon (Pixel 7, mobil Chrome)
//   android-pc   — o'sha telefon, lekin Chrome «Kompyuter versiyasi» yoqilgan: o'zini kompyuter deb ko'rsatadi
//                  (sensorli ekran qoladi). #35 dagi xato shu holatda bo'lgan.
//   iphone       — iPhone o'lchami va UA'si (Chromium dvigatelida)
//   desktop      — oddiy kompyuter (taqqoslash uchun)
// Mikrofon soxta: Chrome o'zi «pip-pip» ovoz beradi, ruxsat oynasi chiqmaydi.
import {defineConfig, devices} from '@playwright/test';

const DESKTOP_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const PORT = 4178;

export default defineConfig({
  testDir: './specs',
  timeout: 45_000,
  expect: {timeout: 8_000},
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    permissions: ['microphone'],
    trace: 'off',
    launchOptions: {args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']}
  },
  projects: [
    {name: 'android', use: {...devices['Pixel 7']}},
    {name: 'android-pc', use: {...devices['Pixel 7'], userAgent: DESKTOP_UA, isMobile: false}},
    {name: 'iphone', use: {...devices['iPhone 14'], browserName: 'chromium'}},
    {name: 'desktop', use: {...devices['Desktop Chrome']}}
  ],
  webServer: {command: 'node harness/serve.mjs', url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: !process.env.CI, env: {PORT: String(PORT)}}
});
