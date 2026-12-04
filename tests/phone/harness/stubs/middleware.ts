export function getMiddleware() { const m: any = {get: () => () => true, clean() {}, create: () => m, destroy() {}}; return m; }
