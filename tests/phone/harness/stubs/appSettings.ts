// tweb'dagi @stores/appSettings o'rniga: sozlamalar oddiy obyektda, har o'zgartirish window.__tzSettings ga yoziladi.
export const appSettings: any = {liteMode: {all: false, gif: false, video: false}, autoDownload: {photo: {}, video: {}, file: {}}, autoDownloadNew: {pFlags: {}}};
const log: any[] = ((window as any).__tzSettings ||= []);
export async function setAppSettings(key: string, ...rest: any[]) {
  log.push([key, ...rest]);
  if(rest.length === 1 && rest[0] && typeof rest[0] === 'object' && !Array.isArray(rest[0])) appSettings[key] = {...appSettings[key], ...rest[0]};
  else if(rest.length === 1) appSettings[key] = rest[0];
  else if(rest.length === 2) appSettings[key] = {...appSettings[key], [rest[0]]: rest[1]};
}
export const useAppSettings = () => [appSettings, setAppSettings];
