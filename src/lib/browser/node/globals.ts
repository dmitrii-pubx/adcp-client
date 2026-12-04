import { Buffer } from 'buffer';

const env: Record<string, string | undefined> = { NODE_ENV: 'development' };
const argv: string[] = [];
const versions: Record<string, string> = { node: '22.0.0' };

const process = {
  env,
  argv,
  platform: 'browser',
  version: 'v22.0.0',
  versions,
  pid: 0,
  cwd: () => '/',
  nextTick: (fn: (...args: unknown[]) => void, ...args: unknown[]) => queueMicrotask(() => fn(...args)),
  emitWarning: (warning: unknown) => console.warn(warning),
  hrtime: Object.assign(
    (previous?: [number, number]): [number, number] => {
      const ns = Math.round(performance.now() * 1e6);
      const now: [number, number] = [Math.floor(ns / 1e9), ns % 1e9];
      return previous ? [now[0] - previous[0], now[1] - previous[1]] : now;
    },
    { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }
  ),
  memoryUsage: () => ({ heapUsed: 0, heapTotal: 0, rss: 0, external: 0, arrayBuffers: 0 }),
  on: () => process,
  once: () => process,
  off: () => process,
  removeListener: () => process,
  listenerCount: () => 0,
};

// Node timers return objects with unref()/ref(); browser timers return numbers.
for (const name of ['unref', 'ref'] as const) {
  if (!(name in Number.prototype)) {
    Object.defineProperty(Number.prototype, name, {
      value() {
        return this;
      },
    });
  }
}
if (!('hasRef' in Number.prototype)) {
  Object.defineProperty(Number.prototype, 'hasRef', { value: () => true });
}

export { Buffer, process };
