// Browser build: agents are reached in-process, so there is no network transport to pin.

export class AgentTransportPolicyError extends TypeError {
  readonly code = 'agent_transport_policy_refused';
  constructor(message: string) {
    super(message);
    this.name = 'AgentTransportPolicyError';
  }
}

export interface AgentTransportFetchOptions {
  trustedFetchFn?: typeof fetch;
  allowPrivateIp?: boolean;
  maxRedirects?: number;
  allowPrivateInitialOrigin?: boolean;
  requireHttps?: boolean;
}

export function createAgentTransportFetch(agentUrl: string, _options: AgentTransportFetchOptions = {}): typeof fetch {
  return () =>
    Promise.reject(new AgentTransportPolicyError(`Network agents are not supported in the browser build: ${agentUrl}`));
}
