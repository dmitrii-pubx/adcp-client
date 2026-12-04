import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
import type { AdcpServerTransport } from '../server/adcp-server';

export interface WireMessage {
  from: string;
  to: string;
  message: JSONRPCMessage;
  at: number;
}

export interface LinkOptions {
  caller: string;
  callee: string;
  onMessage?: (event: WireMessage) => void;
}

interface ConnectableServer {
  connect(transport: AdcpServerTransport): Promise<void>;
}

function tap(transport: InMemoryTransport, from: string, to: string, onMessage?: LinkOptions['onMessage']) {
  if (!onMessage) return transport;
  const send = transport.send.bind(transport);
  transport.send = async (message, options) => {
    onMessage({ from, to, message, at: Date.now() });
    return send(message, options);
  };
  return transport;
}

/** Connects a fresh MCP client to `server` over an in-memory pair; each server instance accepts one link. */
export async function linkInProcess(server: ConnectableServer, options: LinkOptions): Promise<Client> {
  const { caller, callee, onMessage } = options;
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: caller, version: '0.0.0' });
  await Promise.all([
    client.connect(tap(clientSide, caller, callee, onMessage)),
    server.connect(tap(serverSide, callee, caller, onMessage)),
  ]);
  return client;
}
