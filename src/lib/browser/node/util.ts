export function isDeepStrictEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [key, value] of a) if (!b.has(key) || !isDeepStrictEqual(value, b.get(key))) return false;
    return true;
  }
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    for (const value of a) if (!b.has(value)) return false;
    return true;
  }
  const aKeys = Reflect.ownKeys(a);
  const bKeys = Reflect.ownKeys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    key =>
      Object.prototype.propertyIsEnumerable.call(b, key) && isDeepStrictEqual(Reflect.get(a, key), Reflect.get(b, key))
  );
}

export function inspect(value: unknown): string {
  if (typeof value === 'string') return `'${value}'`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function format(template: unknown, ...args: unknown[]): string {
  if (typeof template !== 'string') return [template, ...args].map(arg => inspect(arg)).join(' ');
  let index = 0;
  const out = template.replace(/%[sdijo%]/g, token => {
    if (token === '%%') return '%';
    const arg = args[index++];
    return token === '%s' ? String(arg) : token === '%d' || token === '%i' ? String(Number(arg)) : inspect(arg);
  });
  return [out, ...args.slice(index).map(arg => inspect(arg))].join(' ');
}

export function promisify<A extends unknown[], R>(
  fn: (...args: [...A, (error: unknown, result: R) => void]) => void
): (...args: A) => Promise<R> {
  return (...args: A) =>
    new Promise((resolve, reject) => fn(...args, (error, result) => (error ? reject(error) : resolve(result))));
}

export function deprecate<F>(fn: F): F {
  return fn;
}

export const types = {
  isPromise: (value: unknown): boolean => value instanceof Promise,
  isDate: (value: unknown): boolean => value instanceof Date,
  isRegExp: (value: unknown): boolean => value instanceof RegExp,
  isUint8Array: (value: unknown): boolean => value instanceof Uint8Array,
};

export const TextEncoder = globalThis.TextEncoder;
export const TextDecoder = globalThis.TextDecoder;

export default { isDeepStrictEqual, inspect, format, promisify, deprecate, types, TextEncoder, TextDecoder };
