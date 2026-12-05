// tweb'dagi akkaunt modullari o'rniga (mobile.ts pastki paneli uchun): bitta akkaunt.
const AccountController = {get: async(_n: number): Promise<any> => ({userId: 1})};
export default AccountController;
export const getCurrentAccount = () => 1;
export const createProxiedManagersForAccount = (_n: number): any => (window as any).__tzRoot?.managers;
