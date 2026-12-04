import type { Client as MCPClient } from '@modelcontextprotocol/sdk/client/index.js';
import { AgentClient, type InProcessAgentClientConfig } from '../core/AgentClient';
import { createAdcpServer as createNodeAdcpServer, type AdcpServerConfig } from '../server/create-adcp-server';
import type { AdcpServer } from '../server/adcp-server';
import type { AgentConfig } from '../types/adcp';
import type { ValidationMode } from '../validation/client-hooks';
import { BROWSER_ADCP_VERSION } from './version';

export { AgentClient, type InProcessAgentClientConfig } from '../core/AgentClient';
export type { AdcpServerConfig } from '../server/create-adcp-server';
export type { AdcpServer } from '../server/adcp-server';
export type { AgentConfig } from '../types/adcp';
export type { GovernanceConfig, CampaignGovernanceConfig } from '../core/GovernanceTypes';
export { InMemoryStateStore } from '../server/state-store';
export { createIdempotencyStore } from '../server/idempotency/store';
export { memoryBackend } from '../server/idempotency/backends/memory';
export { linkInProcess, type LinkOptions, type WireMessage } from './link';
export { initAdcpBrowser, type InitOptions, type SchemaProtocol } from './init';
export { BROWSER_ADCP_VERSION } from './version';

/** A playground surfaces every schema violation, so both sides default to strict. */
const STRICT_VALIDATION: { requests: ValidationMode; responses: ValidationMode } = {
  requests: 'strict',
  responses: 'strict',
};

/** `createAdcpServer` pinned to the browser build's AdCP release unless the config says otherwise. */
export function createAdcpServer<TAccount = unknown>(config: AdcpServerConfig<TAccount>): AdcpServer {
  return createNodeAdcpServer<TAccount>({
    adcpVersion: BROWSER_ADCP_VERSION,
    ...config,
    validation: { ...STRICT_VALIDATION, ...config.validation },
  });
}

/** An `AgentClient` over a linked in-process MCP client, pinned to the browser build's AdCP release. */
export function connectAgent(mcpClient: MCPClient, config: InProcessAgentClientConfig = {}): AgentClient {
  return AgentClient.fromMCPClient(mcpClient, {
    adcpVersion: BROWSER_ADCP_VERSION,
    ...config,
    validation: { ...STRICT_VALIDATION, ...config.validation },
  });
}

/** An `AgentConfig` for an in-process agent, e.g. as `governance.campaign.agent`. */
export function inProcessAgent(id: string, mcpClient: MCPClient, name = id): AgentConfig {
  return { id, name, agent_uri: `adcp-in-process://${id}`, protocol: 'mcp', _inProcessMcpClient: mcpClient };
}
