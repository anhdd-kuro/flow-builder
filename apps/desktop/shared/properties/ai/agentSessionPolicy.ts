import type { AgentId } from './agentIds';

interface AgentSessionPolicy {
  readonly dangerousModes: readonly string[];
  readonly canCompact: boolean;
}

// Resuming a session and displaying its menu must agree on which modes need fresh consent.
export const AGENT_SESSION_POLICY: Readonly<Record<AgentId, AgentSessionPolicy>> = {
  claude: { dangerousModes: ['bypassPermissions'], canCompact: true },
  codex: { dangerousModes: ['agent-full-access'], canCompact: false },
  gemini: { dangerousModes: ['yolo'], canCompact: false },
  antigravity: { dangerousModes: [], canCompact: false },
  opencode: { dangerousModes: [], canCompact: true },
};

/** Whether choosing this mode gives the agent unrestricted access, so the person is asked first. */
export function isDangerousMode(agent: AgentId, mode: string): boolean {
  return AGENT_SESSION_POLICY[agent].dangerousModes.includes(mode);
}

export function canCompact(agent: AgentId): boolean {
  return AGENT_SESSION_POLICY[agent].canCompact;
}
