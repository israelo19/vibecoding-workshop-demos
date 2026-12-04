// Tiny event bus matching the engine's bus contract: { on, off, emit }.
export function createBus() {
  const map = new Map();
  return {
    on(evt, fn) {
      if (!map.has(evt)) map.set(evt, new Set());
      map.get(evt).add(fn);
      return () => this.off(evt, fn);
    },
    off(evt, fn) {
      const set = map.get(evt);
      if (set) set.delete(fn);
    },
    emit(evt, data) {
      const set = map.get(evt);
      if (set) for (const fn of [...set]) fn(data);
      const any = map.get('*');
      if (any) for (const fn of [...any]) fn(evt, data);
    },
  };
}
