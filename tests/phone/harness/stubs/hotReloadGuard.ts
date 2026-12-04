// tweb'dagi `hotReloadGuard` o'rniga: Toza kodi faqat `appImManager.chat.input` ni o'qiydi — uni sinov sahifasi beradi.
export const hotReloadGuard = {
  get appImManager() { return (window as any).__tz?.appImManager; }
};
export const hotReloadGuardReady = async(): Promise<void> => undefined;
