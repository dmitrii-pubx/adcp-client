import { registerSchemaFiles } from './node/schema-files';
import { BASE_CHUNK, PROTOCOL_CHUNKS, SCHEMA_PROTOCOLS, type SchemaProtocol } from './generated/schema-chunks';

export type { SchemaProtocol } from './generated/schema-chunks';

export interface InitOptions {
  /** Protocol areas whose schemas to load; omitted loads all of them. */
  protocols?: readonly SchemaProtocol[];
}

const loaded = new Map<string, Promise<void>>();

function load(name: string, chunk: () => Promise<{ default: Readonly<Record<string, unknown>> }>): Promise<void> {
  let pending = loaded.get(name);
  if (!pending) {
    pending = chunk().then(module => registerSchemaFiles(module.default));
    loaded.set(name, pending);
  }
  return pending;
}

/** Loads the AdCP schemas the SDK validates against. Call before creating agents. */
export async function initAdcpBrowser(options: InitOptions = {}): Promise<void> {
  const protocols = options.protocols ?? SCHEMA_PROTOCOLS;
  await Promise.all([
    load('base', BASE_CHUNK),
    ...protocols.map(protocol => load(protocol, PROTOCOL_CHUNKS[protocol])),
  ]);
}
