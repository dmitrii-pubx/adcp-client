export const URL = globalThis.URL;
export const URLSearchParams = globalThis.URLSearchParams;

export function fileURLToPath(url: string | URL): string {
  return new globalThis.URL(String(url)).pathname;
}

export function pathToFileURL(path: string): URL {
  return new globalThis.URL(`file://${path}`);
}

export function domainToASCII(domain: string): string {
  try {
    return new globalThis.URL(`http://${domain}`).hostname;
  } catch {
    return '';
  }
}

export default { URL, URLSearchParams, fileURLToPath, pathToFileURL, domainToASCII };
