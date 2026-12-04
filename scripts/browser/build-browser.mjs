// Builds src/lib/browser/index.ts into browser-dist/index.js plus lazily imported schema chunks in browser-dist/schemas/.
// No esbuild code splitting: it breaks init order for modules the SDK require()s lazily (zod ends up uninitialized).
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules, createRequire } from 'node:module';
import { build } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC_LIB = path.join(ROOT, 'src/lib');
const NODE_SHIMS = path.join(SRC_LIB, 'browser/node');
const OUT = path.join(ROOT, 'browser-dist');
const SCHEMA_CHUNKS = path.join(SRC_LIB, 'browser/generated/schemas');
const minify = !process.argv.includes('--no-minify');

// Node built-ins with a browser implementation in src/lib/browser/node or a small npm package.
const BUILTIN_SHIMS = {
  fs: path.join(NODE_SHIMS, 'fs.ts'),
  crypto: path.join(NODE_SHIMS, 'crypto.ts'),
  util: path.join(NODE_SHIMS, 'util.ts'),
  url: path.join(NODE_SHIMS, 'url.ts'),
  async_hooks: path.join(NODE_SHIMS, 'async_hooks.ts'),
  net: path.join(NODE_SHIMS, 'net.ts'),
  path: 'path-browserify/',
  buffer: 'buffer/',
  events: 'events/',
};
// npm packages named like built-ins: resolve to files up front so the resolver can't loop back here.
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
for (const [name, spec] of Object.entries(BUILTIN_SHIMS)) {
  if (!path.isAbsolute(spec)) BUILTIN_SHIMS[name] = requireFromRoot.resolve(spec);
}

// Every other built-in resolves to a module whose named exports throw when used.
// Names are learned from the build's "No matching export" errors.
const stubbedNames = new Map();

const builtins = new Set(builtinModules.flatMap(name => [name, `node:${name}`]));
const baseName = spec => spec.replace(/^node:/, '').replace(/\/promises$/, '');

const nodePlugin = {
  name: 'browser-node',
  setup(b) {
    // Schema chunks stay separate files, fetched by a runtime import() relative to index.js.
    b.onResolve({ filter: /\/schemas\/[^/]+\.js$/ }, args =>
      args.importer.includes('/browser/generated/')
        ? { path: `./schemas/${path.basename(args.path)}`, external: true }
        : undefined
    );
    // require('zod') would otherwise pull zod's CJS build alongside the ESM one every import uses.
    b.onResolve({ filter: /^zod(\/|$)/ }, args =>
      args.kind === 'require-call'
        ? b.resolve(args.path, { kind: 'import-statement', importer: args.importer, resolveDir: args.resolveDir })
        : undefined
    );
    b.onResolve({ filter: /.*/ }, args => {
      if (!builtins.has(args.path)) return undefined;
      const name = args.path.replace(/^node:/, '');
      if (name === 'fs/promises') return { path: 'fs/promises', namespace: 'node-stub' };
      const shim = BUILTIN_SHIMS[name];
      return shim ? { path: shim } : { path: name, namespace: 'node-stub' };
    });
    b.onLoad({ filter: /.*/, namespace: 'node-stub' }, args => {
      if (args.path === 'fs/promises') {
        return {
          contents: `import fs from ${JSON.stringify(BUILTIN_SHIMS.fs)}; export const { readFile, stat, readdir, access, writeFile, mkdir, rm } = fs.promises; export default fs.promises;`,
          resolveDir: ROOT,
        };
      }
      const names = [...(stubbedNames.get(args.path) ?? [])];
      const thrower = n => `() => { throw new Error('node:${args.path}.${n} is not available in the browser build'); }`;
      return {
        contents: [
          ...names.map(n => `export const ${n} = ${thrower(n)};`),
          `export default { ${names.join(', ')} };`,
        ].join('\n'),
        loader: 'js',
      };
    });
    // A sibling `x.browser.ts` replaces `x.ts` anywhere under src/lib.
    b.onLoad({ filter: /src\/lib\/.*\.ts$/ }, args => {
      const browserFile = args.path.replace(/\.ts$/, '.browser.ts');
      const file = !args.path.endsWith('.browser.ts') && fs.existsSync(browserFile) ? browserFile : args.path;
      let contents = fs.readFileSync(file, 'utf8');
      // Schema data is looked up relative to __dirname; map src/lib/<dir> onto the virtual LIB_ROOT.
      if (/\b__(dirname|filename)\b/.test(contents)) {
        const rel = path.relative(SRC_LIB, file);
        contents =
          `const __dirname = ${JSON.stringify(`/adcp/${path.dirname(rel)}`)}, __filename = ${JSON.stringify(`/adcp/${rel.replace(/\.ts$/, '.js')}`)};\n` +
          contents;
      }
      return { contents, loader: 'ts', resolveDir: path.dirname(args.path) };
    });
  },
};

async function once() {
  return build({
    entryPoints: { index: path.join(SRC_LIB, 'browser/index.ts') },
    outdir: OUT,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify,
    metafile: true,
    logLevel: 'silent',
    define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
    inject: [path.join(NODE_SHIMS, 'globals.ts')],
    plugins: [nodePlugin],
  });
}

fs.rmSync(OUT, { recursive: true, force: true });
for (let pass = 0; ; pass++) {
  try {
    const result = await once();
    fs.writeFileSync(path.join(ROOT, 'browser-dist.meta.json'), JSON.stringify(result.metafile));
    fs.mkdirSync(path.join(OUT, 'schemas'));
    for (const file of fs.readdirSync(SCHEMA_CHUNKS).filter(f => f.endsWith('.js'))) {
      fs.copyFileSync(path.join(SCHEMA_CHUNKS, file), path.join(OUT, 'schemas', file));
    }
    const stubs = Object.fromEntries([...stubbedNames].map(([k, v]) => [k, [...v].sort()]));
    console.log(`built browser-dist after ${pass + 1} pass(es); throwing stubs: ${JSON.stringify(stubs)}`);
    break;
  } catch (error) {
    let learned = 0;
    for (const e of error.errors ?? []) {
      const m = e.text.match(/No matching export in "node-stub:([^"]+)" for import "([^"]+)"/);
      if (!m) continue;
      const names = stubbedNames.get(m[1]) ?? new Set();
      if (!names.has(m[2])) learned++;
      names.add(m[2]);
      stubbedNames.set(m[1], names);
    }
    if (!learned || pass > 10) {
      for (const e of (error.errors ?? []).slice(0, 25))
        console.error(`${e.location?.file}:${e.location?.line} ${e.text}`);
      if (!error.errors) console.error(error);
      process.exit(1);
    }
  }
}
