/**
 * Browsers have no async context. A store stays visible until run()'s promise settles,
 * so this is only correct when calls into the SDK run one at a time.
 */
export class AsyncLocalStorage<T> {
  private stack: T[] = [];

  getStore(): T | undefined {
    return this.stack[this.stack.length - 1];
  }

  run<R>(store: T, fn: (...args: unknown[]) => R, ...args: unknown[]): R {
    this.stack.push(store);
    let result: R;
    try {
      result = fn(...args);
    } catch (error) {
      this.release(store);
      throw error;
    }
    if (result instanceof Promise) {
      const release = () => this.release(store);
      void result.then(release, release);
    } else {
      this.release(store);
    }
    return result;
  }

  exit<R>(fn: (...args: unknown[]) => R, ...args: unknown[]): R {
    const saved = this.stack;
    this.stack = [];
    try {
      return fn(...args);
    } finally {
      this.stack = saved;
    }
  }

  enterWith(store: T): void {
    this.stack.push(store);
  }

  disable(): void {
    this.stack = [];
  }

  private release(store: T): void {
    const index = this.stack.lastIndexOf(store);
    if (index >= 0) this.stack.splice(index, 1);
  }
}

export class AsyncResource {
  runInAsyncScope<R>(fn: (...args: unknown[]) => R, thisArg?: unknown, ...args: unknown[]): R {
    return fn.apply(thisArg, args);
  }
  static bind<F>(fn: F): F {
    return fn;
  }
  bind<F>(fn: F): F {
    return fn;
  }
}

export default { AsyncLocalStorage, AsyncResource };
