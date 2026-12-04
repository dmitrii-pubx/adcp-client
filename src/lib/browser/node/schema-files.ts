/** Virtual stand-in for the SDK's `dist/lib` directory; build-browser.mjs points `__dirname` below it. */
export const LIB_ROOT = '/adcp';

const files = new Map<string, unknown>();
const texts = new Map<string, string>();
const dirs = new Map<string, Set<string>>();

/** Schema documents keyed by path relative to LIB_ROOT; serialized lazily when the loader reads one. */
export function registerSchemaFiles(entries: Readonly<Record<string, unknown>>): void {
  for (const [relative, document] of Object.entries(entries)) {
    const full = `${LIB_ROOT}/${relative}`;
    files.set(full, document);
    const parts = full.split('/');
    parts.forEach((part, i) => {
      if (i < 2) return;
      const dir = parts.slice(0, i).join('/');
      let children = dirs.get(dir);
      if (!children) dirs.set(dir, (children = new Set()));
      children.add(part);
    });
  }
}

export function readSchemaFile(path: string): string | undefined {
  const cached = texts.get(path);
  if (cached !== undefined) return cached;
  if (!files.has(path)) return undefined;
  const text = JSON.stringify(files.get(path));
  texts.set(path, text);
  return text;
}

export function hasSchemaFile(path: string): boolean {
  return files.has(path);
}

export function isSchemaDir(path: string): boolean {
  return dirs.has(path);
}

export function listSchemaDir(path: string): string[] | undefined {
  const children = dirs.get(path);
  return children ? [...children].sort() : undefined;
}
