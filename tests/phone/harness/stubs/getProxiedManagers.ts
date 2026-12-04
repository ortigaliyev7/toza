import rootScope from './rootScope';
export const createProxiedManagersForAccount = (_n: number) => (rootScope as any).managers;
