// tweb'dagi `hotReloadGuard` o'rniga: `appImManager` ni sinov sahifasi beradi (`window.__tz`), qolganini (wrapPhoto, toast…)
// sahifa xohlasa `window.__tzGuard` orqali beradi. Berilmaganlari `undefined` — Toza kodi bunga tayyor bo'lishi kerak.
export const hotReloadGuard: any = new Proxy({}, {
  get: (_t, k: string) => k === 'appImManager' ? ((window as any).__tz?.appImManager ?? (window as any).__tzGuard?.appImManager) : (window as any).__tzGuard?.[k]
});
export const hotReloadGuardReady = async(): Promise<void> => undefined;
