// tweb'dagi themeController o'rniga: applyAppColor rangni <html> ga qo'yadi va chaqiruvlarni yozib boradi (sinov tekshiradi).
const calls: any[] = [];
(window as any).__tzTheme = calls;
const themeController = {
  getTheme: () => ({name: document.documentElement.classList.contains('night') ? 'night' : 'day'}),
  applyAppColor({name, hex, element}: {name: string; hex: string; element: HTMLElement}) { calls.push([name, hex]); element.style.setProperty('--' + name, hex); },
  setTheme() { calls.push(['setTheme']); }
};
export default themeController;
