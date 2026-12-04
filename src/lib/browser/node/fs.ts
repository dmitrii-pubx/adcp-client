import { Buffer } from 'buffer';
import { hasSchemaFile, isSchemaDir, listSchemaDir, readSchemaFile } from './schema-files';

type PathLike = string | URL;
type ReadOptions = BufferEncoding | { encoding?: BufferEncoding | null } | null | undefined;

interface FsError extends Error {
  code: string;
}

function fsError(code: string, message: string): FsError {
  return Object.assign(new Error(message), { code });
}

function normalize(path: PathLike): string {
  const text = path instanceof URL ? path.pathname : String(path);
  return text.length > 1 ? text.replace(/\/+$/, '') : text;
}

function encodingOf(options: ReadOptions): BufferEncoding | undefined {
  if (typeof options === 'string') return options;
  return options?.encoding ?? undefined;
}

export function existsSync(path: PathLike): boolean {
  const p = normalize(path);
  return hasSchemaFile(p) || isSchemaDir(p);
}

export function readFileSync(path: PathLike, options?: ReadOptions): string | Buffer {
  const p = normalize(path);
  const text = readSchemaFile(p);
  if (text === undefined) throw fsError('ENOENT', `ENOENT: no such file or directory, open '${p}'`);
  return encodingOf(options) ? text : Buffer.from(text, 'utf8');
}

class Stats {
  readonly ino = 0;
  readonly mode = 0o444;
  readonly uid = 0;
  readonly mtimeMs = 0;
  readonly ctimeMs = 0;
  readonly mtimeNs = 0n;
  readonly ctimeNs = 0n;
  constructor(
    private readonly file: boolean,
    readonly size: number
  ) {}
  isFile(): boolean {
    return this.file;
  }
  isDirectory(): boolean {
    return !this.file;
  }
  isSymbolicLink(): boolean {
    return false;
  }
}

export function statSync(path: PathLike, options?: { throwIfNoEntry?: boolean }): Stats | undefined {
  const p = normalize(path);
  const text = readSchemaFile(p);
  if (text !== undefined) return new Stats(true, text.length);
  if (isSchemaDir(p)) return new Stats(false, 0);
  if (options?.throwIfNoEntry === false) return undefined;
  throw fsError('ENOENT', `ENOENT: no such file or directory, stat '${p}'`);
}

export const lstatSync = statSync;

interface Dirent {
  name: string;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}

export function readdirSync(path: PathLike, options?: { withFileTypes?: boolean }): string[] | Dirent[] {
  const p = normalize(path);
  const names = listSchemaDir(p);
  if (!names) throw fsError('ENOENT', `ENOENT: no such file or directory, scandir '${p}'`);
  if (!options?.withFileTypes) return names;
  return names.map(name => {
    const file = hasSchemaFile(`${p}/${name}`);
    return { name, isFile: () => file, isDirectory: () => !file, isSymbolicLink: () => false };
  });
}

export function realpathSync(path: PathLike): string {
  return normalize(path);
}
realpathSync.native = realpathSync;

function readOnly(name: string): () => never {
  return () => {
    throw fsError('EROFS', `fs.${name} is not available in the browser build`);
  };
}

export const writeFileSync = readOnly('writeFileSync');
export const appendFileSync = readOnly('appendFileSync');
export const mkdirSync = readOnly('mkdirSync');
export const mkdtempSync = readOnly('mkdtempSync');
export const rmSync = readOnly('rmSync');
export const unlinkSync = readOnly('unlinkSync');
export const renameSync = readOnly('renameSync');
export const openSync = readOnly('openSync');
export const closeSync = readOnly('closeSync');
export const writeSync = readOnly('writeSync');
export const fsyncSync = readOnly('fsyncSync');
export const createReadStream = readOnly('createReadStream');
export const createWriteStream = readOnly('createWriteStream');
export const watch = readOnly('watch');

export const constants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, O_RDONLY: 0 };

export const promises = {
  readFile: async (path: PathLike, options?: ReadOptions) => readFileSync(path, options),
  stat: async (path: PathLike) => statSync(path),
  readdir: async (path: PathLike, options?: { withFileTypes?: boolean }) => readdirSync(path, options),
  access: async (path: PathLike) => {
    if (!existsSync(path)) throw fsError('ENOENT', `ENOENT: no such file or directory, access '${normalize(path)}'`);
  },
  writeFile: async () => readOnly('promises.writeFile')(),
  mkdir: async () => readOnly('promises.mkdir')(),
  rm: async () => readOnly('promises.rm')(),
};

export default {
  existsSync,
  readFileSync,
  statSync,
  lstatSync,
  readdirSync,
  realpathSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  renameSync,
  openSync,
  closeSync,
  writeSync,
  fsyncSync,
  createReadStream,
  createWriteStream,
  watch,
  constants,
  promises,
};
