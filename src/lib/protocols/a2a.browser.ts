// Browser build: in-page agents speak MCP only, so the A2A transport (and its SDK) is left out.
export interface A2ALegacyCompatOptions {
  enabled: boolean;
}

export interface A2ASessionIds {
  contextId?: string;
  taskId?: string;
}

const unsupported = (): Error => new Error('A2A is not available in the browser build; link agents over MCP');

export function closeA2AConnections(): void {}

export async function cancelA2ATask(): Promise<void> {
  throw unsupported();
}

export async function createA2AClientFromCardUrl(): Promise<never> {
  throw unsupported();
}

export async function callA2ATool(): Promise<never> {
  throw unsupported();
}
