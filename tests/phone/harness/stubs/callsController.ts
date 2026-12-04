// tweb'dagi qo'ng'iroqlar boshqaruvchisi o'rniga: sinov `__tz.startCall()` bilan soxta qo'ng'iroq beradi.
type Fn = (d: any) => void;
const subs: Fn[] = [];
const callsController = {
  currentCall: undefined as any,
  addEventListener(name: string, fn: Fn) { if(name === 'instance') subs.push(fn); },
  emitInstance(instance: any) { this.currentCall = instance; subs.forEach((f) => f({instance})); }
};
export default callsController;
