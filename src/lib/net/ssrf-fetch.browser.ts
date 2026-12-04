// Browser build: no outbound fetches; agents are reached in-process.

export type SsrfRefusedCode =
  | 'invalid_url'
  | 'url_credentials'
  | 'scheme_not_allowed'
  | 'non_https_without_opt_in'
  | 'dns_lookup_failed'
  | 'dns_empty'
  | 'always_blocked_address'
  | 'private_address'
  | 'body_exceeds_limit';

export const SSRF_TRANSIENT_CODES: ReadonlySet<SsrfRefusedCode> = new Set([
  'dns_lookup_failed',
  'dns_empty',
  'body_exceeds_limit',
]);

export class SsrfRefusedError extends Error {
  readonly code: SsrfRefusedCode;
  readonly url: string;
  readonly hostname?: string;
  readonly address?: string;

  constructor(code: SsrfRefusedCode, message: string, meta: { url: string; hostname?: string; address?: string }) {
    super(message);
    this.name = 'SsrfRefusedError';
    this.code = code;
    this.url = meta.url;
    this.hostname = meta.hostname;
    this.address = meta.address;
  }
}

export interface SsrfFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  allowPrivateIp?: boolean;
  timeoutMs?: number;
  maxBodyBytes?: number;
  signal?: AbortSignal;
  trustedFetchFn?: typeof fetch;
}

export interface SsrfFetchResult {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
  pinnedAddress?: string;
  pinnedFamily?: 4 | 6;
  connectionPinned: boolean;
}

export async function ssrfSafeFetch(url: string, _options: SsrfFetchOptions = {}): Promise<SsrfFetchResult> {
  throw new SsrfRefusedError('scheme_not_allowed', 'Outbound fetches are not supported in the browser build', { url });
}

export function decodeBodyAsJsonOrText(body: Uint8Array, contentType: string | undefined): unknown {
  if (body.byteLength === 0) return null;
  const text = new TextDecoder().decode(body);
  if (contentType?.toLowerCase().includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}
