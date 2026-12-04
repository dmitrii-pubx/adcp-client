// Browser build: no on-disk validator cache; validators compile in memory.

export interface CachedValidatorEntry {
  validate: ((data: unknown) => boolean) & { errors?: unknown };
  rootSchemaId: string | undefined;
}

export interface ValidatorCache {
  read(key: string): CachedValidatorEntry | undefined;
  write(key: string, moduleCode: string, rootSchemaId: string | undefined): void;
  readData(key: string): unknown;
  writeData(key: string, value: unknown): void;
}

export function openValidatorCache(_dir: string, _requireFrom: string): ValidatorCache | undefined {
  return undefined;
}

export function filesDigest(files: readonly string[]): string {
  return files.join('\0');
}

export function validatorCacheKey(parts: readonly unknown[]): string {
  return JSON.stringify(parts);
}
