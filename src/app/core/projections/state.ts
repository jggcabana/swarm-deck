import { AgentLoad, Payloads, RelayEvent, Usage, WorkerState } from '../events/event';

export type MachineStatus = 'online' | 'offline' | 'unknown';
export type AgentStatus = 'idle' | 'initializing' | 'busy' | 'awaiting approval' | 'blocked' | 'stalled' | 'failed' | 'offline';
export type TaskStatus = 'queued' | 'leased' | 'running' | 'blocked' | 'awaiting approval' | 'completed' | 'failed' | 'cancelled';
export interface Machine {
  id: string; status: MachineStatus; name?: string; capabilities: string[];
  lastHeartbeat?: string; reason?: string;
  resources?: { cpuPercent: number | null; ramPercent: number | null; simulated: boolean; asOf: string };
}
export interface Agent {
  id: string; machineId: string; status: AgentStatus; workerState?: WorkerState;
  role?: string; runtime?: string; capabilities: string[]; activeAttempt?: string;
  reason?: string; lastHeartbeat?: string; lastProgress?: string;
  control?: Payloads['ControlIssued'];
  leaseCapacity?: number; load?: AgentLoad; loadAsOf?: string;
}
export interface Task {
  id: string; status: TaskStatus; title?: string; dependsOn: string[]; requiredCapabilities: string[];
  currentAttempt?: string; reason?: string; progressPercent?: number | null; summary?: string;
  approvalResumeStatus?: TaskStatus; deadline?: string; poisonAttempts?: number;
  boardRef?: string; subagentId?: string;
}
export interface Attempt {
  id: string; taskId: string; machineId: string; agentId: string; leaseId: string; expiresAt: string;
  status: 'leased' | 'running' | 'completed' | 'failed' | 'expired' | 'cancelled' | 'superseded';
  acquiredAt: string; finishedAt?: string; lastProgress?: string;
  /** Includes late telemetry; it never grants authority over current task state. */
  events: RelayEvent[];
}
export interface Approval {
  id: string; taskId: string; request?: Payloads['ApprovalRequested']; resolution?: Payloads['ApprovalResolved'];
  requestedAt?: string; resolvedAt?: string; previousStatus?: TaskStatus;
}
export interface UsageReport extends Usage { asOf: string }
export interface Diagnostic { code: string; reason: string; sequence?: number }
export interface ProjectionState {
  streamId: string | null; lastSequence: number; asOf: string | null;
  seenIds: Map<string, number>; seenSequences: Map<number, string>;
  gap: { expected: number; received: number } | null; snapshotRequired: boolean;
  diagnostics: Diagnostic[];
  machines: Map<string, Machine>; agents: Map<string, Agent>; tasks: Map<string, Task>;
  attempts: Map<string, Attempt>; approvals: Map<string, Approval>; usage: Map<string, UsageReport[]>;
  messages: Extract<RelayEvent, { eventType: 'AgentMessageSent' }>[];
  acknowledgements: Extract<RelayEvent, { eventType: 'MessageAcknowledged' }>[];
  controls: Extract<RelayEvent, { eventType: 'ControlIssued' }>[];
  violations: Extract<RelayEvent, { eventType: 'PolicyViolationDetected' }>[];
  rejectedResults: Extract<RelayEvent, { eventType: 'ResultRejected' }>[];
}
/** Tuple encoding avoids collisions between opaque IDs, including slashes and __proto__. */
export const agentKey = (machineId: string, agentId: string): string => JSON.stringify([machineId, agentId]);
export const attemptKey = (taskId: string, attemptId: string): string => JSON.stringify([taskId, attemptId]);
export function emptyProjection(): ProjectionState {
  return { streamId: null, lastSequence: 0, asOf: null, seenIds: new Map(), seenSequences: new Map(), gap: null,
    snapshotRequired: false, diagnostics: [], machines: new Map(), agents: new Map(), tasks: new Map(), attempts: new Map(),
    approvals: new Map(), usage: new Map(), messages: [], acknowledgements: [], controls: [], violations: [], rejectedResults: [] };
}
