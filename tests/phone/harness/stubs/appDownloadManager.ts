// tweb'dagi yuklab olish o'rniga: kelgan ovozli xabar sifatida sinov sahifasi yasagan ovozni (WAV) qaytaradi.
const appDownloadManager = {
  downloadMedia: async(): Promise<Blob> => (window as any).__tz.voiceBlob()
};
export default appDownloadManager;
