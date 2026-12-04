// Browser build: no outbound webhook delivery; the policies stay for code that reads them.
import type { SsrfPolicy } from '../substitution/types';

export const WEBHOOK_SSRF_POLICY: SsrfPolicy = {
  schemes_allowed: ['https'],
  schemes_denied: ['http', 'file', 'gopher', 'ftp', 'ftps', 'data', 'javascript', 'about', 'ws', 'wss'],
  hosts_denied_ipv4_cidrs: [
    '0.0.0.0/8',
    '10.0.0.0/8',
    '100.64.0.0/10',
    '127.0.0.0/8',
    '169.254.0.0/16',
    '172.16.0.0/12',
    '192.0.0.0/24',
    '192.168.0.0/16',
    '224.0.0.0/4',
    '240.0.0.0/4',
  ],
  hosts_denied_ipv6_cidrs: ['::1/128', '::/128', '::ffff:0:0/96', '64:ff9b::/96', 'fc00::/7', 'fe80::/10', 'ff00::/8'],
  hosts_denied_metadata: ['metadata.google.internal', 'metadata', 'metadata.packet.net', 'fd00:ec2::254'],
  host_literal_policy: 'allow',
  shared_private_address_policy: 'deny',
};

export const LOOPBACK_OK_WEBHOOK_SSRF_POLICY: SsrfPolicy = {
  schemes_allowed: ['http', 'https'],
  schemes_denied: ['file', 'gopher', 'ftp', 'ftps', 'data', 'javascript', 'about', 'ws', 'wss'],
  hosts_denied_ipv4_cidrs: [
    '0.0.0.0/8',
    '10.0.0.0/8',
    '100.64.0.0/10',
    '169.254.0.0/16',
    '172.16.0.0/12',
    '192.0.0.0/24',
    '192.168.0.0/16',
    '224.0.0.0/4',
    '240.0.0.0/4',
  ],
  hosts_denied_ipv6_cidrs: ['::ffff:0:0/96', '64:ff9b::/96', 'fc00::/7', 'fe80::/10', 'ff00::/8'],
  hosts_denied_metadata: ['metadata.google.internal', 'metadata', 'metadata.packet.net', 'fd00:ec2::254'],
  host_literal_policy: 'allow',
  shared_private_address_policy: 'allow_loopback',
};

export interface PinAndBindFetchOptions {
  policy?: SsrfPolicy;
}

export function createPinAndBindFetch(_options: PinAndBindFetchOptions = {}): typeof fetch {
  return () => Promise.reject(new Error('Outbound webhook delivery is not supported in the browser build'));
}
