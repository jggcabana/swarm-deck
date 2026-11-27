/** Frozen Relay v0.1 wire types. Strings are opaque and case-sensitive. */
export interface VerificationLeg {
  command: string;
  status: 'PASS' | 'FAIL' | 'NOT-RUN';
  reason?: string;
}
export type WorkerState = 'online' | 'paused' | 'draining' | 'exhausted' | 'offline';
export interface Usage {
  intervalStart: string;
  intervalEnd: string;
  source: 'runner' | 'statusline' | 'transcript' | 'simulated' | 'unknown';
  inputTokens?: number | null;
  outputTokens?: number | null;
  windowPercent?: number | null;
  resetsAt?: string | null;
}
export interface AgentLoad {
  activeSubagents: number; assignedTasks: number;
  subagents: { subagentId: string; runtime: string; taskId: string; state: string }[];
}
export interface Payloads {
  MachineRegistered: { name: string; capabilities: string[] };
  AgentRegistered: { role: string; runtime: string; capabilities: string[]; leaseCapacity?: number };
  HeartbeatReceived: { cpuPercent?: number | null; ramPercent?: number | null; simulated: boolean; exhausted?: boolean;
    renewal?: { leaseId: string; expiresAt: string };
    renewals?: { leaseId: string; taskId: string; attemptId: string; expiresAt: string }[]; load?: AgentLoad };
  MachineDisconnected: { reason: string };
  AgentStatusChanged: { status: string; reason?: string };
  TaskCreated: { title: string; dependsOn: string[]; requiredCapabilities: string[]; boardRef?: string };
  TaskAssigned: { leaseId: string; expiresAt: string };
  TaskStarted: { leaseId: string };
  TaskProgressReported: { summary: string; progressPercent?: number | null; subagentId?: string };
  TaskCompleted: { summary: string; headCommit?: string; verification: VerificationLeg[] };
  TaskFailed: { reason: string; retryable: boolean };
  TaskPoisoned: { attempts: number; lastReason: string };
  TaskExpired: { deadline: string };
  ResultRejected: { code: 'stale-attempt' | 'stale-base' | 'duplicate'; summary: string };
  WorkerStateChanged: { state: WorkerState; reason?: string };
  ControlIssued: { action: 'pause' | 'drain' | 'resume'; operatorId: string };
  TaskLeaseExpired: { leaseId: string; willRetry: boolean };
  TaskRequeued: { reason: string };
  TaskCancelled: { reason: string };
  AgentMessageSent: { recipientType: string; recipientId: string; summary: string;
    messageId?: string; senderId?: string; type?: 'WORK' | 'QUESTION' | 'STATUS';
    taskId?: string; boardRef?: string; senderMachineId?: string };
  MessageAcknowledged: { messageId: string; recipientId: string };
  ApprovalRequested: { approvalId: string; category: string; summary: string; impact: string; simulated?: boolean };
  ApprovalResolved: { approvalId: string; decision: string; operatorId: string; simulated?: boolean };
  PolicyViolationDetected: { ruleId: string; summary: string; severity: string };
  UsageReported: Usage;
}
export type EventType = keyof Payloads;
export interface Envelope {
  schemaVersion: 1;
  streamId: string;
  eventId: string;
  sequence: number;
  eventType: string;
  timestamp: string;
  machineId?: string | null;
  agentId?: string | null;
  taskId?: string | null;
  attemptId?: string | null;
  correlationId?: string | null;
  payload: Record<string, unknown>;
}
type RequiredIds<K extends EventType> = K extends
  'TaskAssigned' | 'TaskStarted' | 'TaskProgressReported' | 'TaskCompleted' | 'TaskFailed' | 'ResultRejected' | 'TaskLeaseExpired'
  ? { machineId: string; agentId: string; taskId: string; attemptId: string }
  : K extends 'AgentRegistered' | 'AgentStatusChanged' | 'WorkerStateChanged' | 'AgentMessageSent' | 'UsageReported'
    ? { machineId: string; agentId: string }
    : K extends 'MachineRegistered' | 'HeartbeatReceived' | 'MachineDisconnected' | 'ControlIssued'
      ? { machineId: string } : K extends 'MessageAcknowledged' ? object : { taskId: string };
export type RelayEvent = { [K in EventType]: Omit<Envelope, 'eventType' | 'payload'> &
  { eventType: K; payload: Payloads[K] } & RequiredIds<K> }[EventType];
