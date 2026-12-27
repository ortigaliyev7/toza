// tweb'dagi akkaunt modullari o'rniga (mobile.ts pastki paneli, yangiliklar lentasi): bitta akkaunt.
import rootScope from './rootScope';
const AccountController = {
  getAccountNumbers: async() => [1],
  get: async(_n: number): Promise<any> => ({userId: 1})
};
export default AccountController;
export const getCurrentAccount = () => 1;
export const createProxiedManagersForAccount = (_n: number): any => (window as any).__tzRoot?.managers ?? (rootScope as any).managers;
