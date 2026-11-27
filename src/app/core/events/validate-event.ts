import { Envelope, EventType, RelayEvent } from './event';

type Check = (value: unknown) => boolean;
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const text: Check = v => typeof v === 'string' && v.trim().length > 0;
const boolean: Check = v => typeof v === 'boolean';
const integer: Check = v => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const positive: Check = v => integer(v) && (v as number) > 0;
const percent: Check = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const strings: Check = v => Array.isArray(v) && v.every(text);
const oneOf = (...values: string[]): Check => v => typeof v === 'string' && values.includes(v);
const optional = (check: Check): Check => v => v === undefined || check(v);
const measurement = (check: Check): Check => v => v == null || check(v);

/** Reject normalized impossible dates (e.g. February 30) as well as offsets. */
export const utcTimestamp: Check = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)) return false;
  const time = Date.parse(v);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === v.slice(0, 19);
};
/** Compare validated UTC timestamps without truncating contract precision to milliseconds. */
export function compareUtcTimestamps(left: string, right: string): number {
  const leftSeconds = left.slice(0, 19), rightSeconds = right.slice(0, 19);
  if (leftSeconds !== rightSeconds) return leftSeconds < rightSeconds ? -1 : 1;
  const fraction = (value: string): string => value.includes('.') ? value.slice(20, -1) : '';
  const a = fraction(left), b = fraction(right), length = Math.max(a.length, b.length);
  const paddedA = a.padEnd(length, '0'), paddedB = b.padEnd(length, '0');
  return paddedA === paddedB ? 0 : paddedA < paddedB ? -1 : 1;
}
const shape = (fields: Record<string, Check>): Check => v => object(v) &&
  Object.entries(fields).every(([key, check]) => check(v[key]));
const verification: Check = v => Array.isArray(v) && v.every(leg =>
  shape({ command: text, status: oneOf('PASS', 'FAIL', 'NOT-RUN'), reason: optional(text) })(leg) &&
  (leg.status === 'PASS' || text(leg.reason)));
const commit: Check = v => typeof v === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(v);
// Fleet strings are sanitized single lines, with the existing event-visible path rules.
const pointer: Check = v => text(v) && typeof v === 'string' &&
  !/[\x00-\x1f\x7f]/.test(v) && !/(?:[a-z]:[\\/]|\\|(?:^|[\s(])(?:\.{1,2}\/|\/(?!\s)|~\/)|https?:\/\/)/i.test(v) &&
  !/(?:bearer\s+|(?:token|password|secret|api[_-]?key)\s*[:=])/i.test(v);
const loadCount: Check = v => integer(v) && (v as number) <= 2147483647;
const load: Check = v => shape({ activeSubagents: loadCount, assignedTasks: loadCount,
  subagents: entries => Array.isArray(entries) && entries.every(shape({ subagentId: pointer, runtime: pointer, taskId: pointer, state: pointer })) &&
    new Set(entries.map(entry => entry.subagentId)).size === entries.length })(v);
const renewals: Check = v => Array.isArray(v) && v.every(shape({ leaseId: text, taskId: text, attemptId: text, expiresAt: utcTimestamp })) &&
  new Set(v.map(entry => entry.leaseId)).size === v.length;
const fleetMessageFields = ['messageId', 'senderId', 'type', 'taskId', 'boardRef', 'senderMachineId'];
function fleetMessage(input: Record<string, unknown>, payload: Record<string, unknown>): boolean {
  if (!fleetMessageFields.some(field => Object.hasOwn(payload, field))) return true;
  if (!shape({ messageId: text, senderId: text, type: oneOf('WORK', 'QUESTION', 'STATUS'),
    recipientType: oneOf('machine', 'commander', 'broadcast'), recipientId: pointer, summary: pointer,
    taskId: optional(pointer), boardRef: optional(pointer), senderMachineId: optional(text) })(payload)) return false;
  if (new TextEncoder().encode(payload['summary'] as string).length > 2048) return false;
  if (payload['type'] === 'WORK' && payload['taskId'] === undefined && payload['boardRef'] === undefined) return false;
  if (payload['recipientType'] !== 'machine' && payload['recipientId'] !== payload['recipientType']) return false;
  if (payload['senderId'] === 'commander' && (input['machineId'] !== 'commander' || input['agentId'] !== 'commander')) return false;
  return payload['senderMachineId'] === undefined || payload['senderMachineId'] === input['machineId'];
}

// Required IDs and recognized payload fields, directly transcribed from the frozen contract.
const schemas: Record<EventType, { ids: string[]; fields: Record<string, Check> }> = {
  MachineRegistered: { ids: ['machineId'], fields: { name: text, capabilities: strings } },
  AgentRegistered: { ids: ['machineId', 'agentId'], fields: { role: text, runtime: text, capabilities: strings,
    leaseCapacity: optional(v => positive(v) && (v as number) <= 16) } },
  HeartbeatReceived: { ids: ['machineId'], fields: { cpuPercent: measurement(percent), ramPercent: measurement(percent), simulated: boolean, exhausted: optional(boolean),
    renewal: optional(shape({ leaseId: text, expiresAt: utcTimestamp })), renewals: optional(renewals), load: optional(load) } },
  MachineDisconnected: { ids: ['machineId'], fields: { reason: text } },
  AgentStatusChanged: { ids: ['machineId', 'agentId'], fields: { status: text, reason: optional(text) } },
  TaskCreated: { ids: ['taskId'], fields: { title: text, dependsOn: strings, requiredCapabilities: strings, boardRef: optional(pointer) } },
  TaskAssigned: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { leaseId: text, expiresAt: utcTimestamp } },
  TaskStarted: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { leaseId: text } },
  TaskProgressReported: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { summary: text, progressPercent: measurement(percent), subagentId: optional(pointer) } },
  TaskCompleted: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { summary: text, headCommit: optional(commit), verification } },
  TaskFailed: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { reason: text, retryable: boolean } },
  TaskPoisoned: { ids: ['taskId'], fields: { attempts: positive, lastReason: text } },
  TaskExpired: { ids: ['taskId'], fields: { deadline: utcTimestamp } },
  ResultRejected: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { code: oneOf('stale-attempt', 'stale-base', 'duplicate'), summary: text } },
  WorkerStateChanged: { ids: ['machineId', 'agentId'], fields: { state: oneOf('online', 'paused', 'draining', 'exhausted', 'offline'), reason: optional(text) } },
  ControlIssued: { ids: ['machineId'], fields: { action: oneOf('pause', 'drain', 'resume'), operatorId: text } },
  TaskLeaseExpired: { ids: ['machineId', 'agentId', 'taskId', 'attemptId'], fields: { leaseId: text, willRetry: boolean } },
  TaskRequeued: { ids: ['taskId'], fields: { reason: text } },
  TaskCancelled: { ids: ['taskId'], fields: { reason: text } },
  AgentMessageSent: { ids: ['machineId', 'agentId'], fields: { recipientType: text, recipientId: text, summary: text } },
  MessageAcknowledged: { ids: [], fields: { messageId: text, recipientId: text } },
  ApprovalRequested: { ids: ['taskId'], fields: { approvalId: text, category: text, summary: text, impact: text, simulated: optional(boolean) } },
  ApprovalResolved: { ids: ['taskId'], fields: { approvalId: text, decision: text, operatorId: text, simulated: optional(boolean) } },
  PolicyViolationDetected: { ids: ['taskId'], fields: { ruleId: text, summary: text, severity: text } },
  UsageReported: { ids: ['machineId', 'agentId'], fields: { intervalStart: utcTimestamp, intervalEnd: utcTimestamp,
    source: oneOf('runner', 'statusline', 'transcript', 'simulated', 'unknown'), inputTokens: measurement(integer),
    outputTokens: measurement(integer), windowPercent: measurement(percent), resetsAt: measurement(utcTimestamp) } },
};
export type ValidationResult =
  | { kind: 'accept'; event: RelayEvent }
  | { kind: 'skip-unknown-event'; event: Envelope; reason: string }
  | { kind: 'invalid-envelope' | 'invalid-payload' | 'unsupported-version'; reason: string };

export function validateEvent(input: unknown): ValidationResult {
  const fail = (kind: 'invalid-envelope' | 'invalid-payload' | 'unsupported-version', reason: string): ValidationResult => ({ kind, reason });
  if (!object(input)) return fail('invalid-envelope', 'Envelope must be an object');
  const envelopeFields: Record<string, Check> = { schemaVersion: positive, streamId: text, eventId: text, sequence: positive,
    eventType: text, timestamp: utcTimestamp, payload: object };
  for (const id of ['machineId', 'agentId', 'taskId', 'attemptId', 'correlationId']) envelopeFields[id] = measurement(text);
  for (const [field, check] of Object.entries(envelopeFields)) {
    if (!check(input[field])) return fail('invalid-envelope', `Invalid envelope field: ${field}`);
  }
  if (input['schemaVersion'] !== 1) return fail('unsupported-version', 'Unsupported schemaVersion');
  const type = input['eventType'] as string;
  if (!Object.hasOwn(schemas, type)) return { kind: 'skip-unknown-event', event: input as unknown as Envelope, reason: `Unknown event type: ${type}` };
  const schema = schemas[type as EventType];
  for (const id of schema.ids) if (!text(input[id])) return fail('invalid-payload', `Required context ID: ${id}`);
  const payload = input['payload'] as Record<string, unknown>;
  for (const [field, check] of Object.entries(schema.fields)) {
    if (!check(payload[field])) return fail('invalid-payload', `Invalid ${type} payload field: ${field}`);
  }
  if (type === 'HeartbeatReceived' && payload['renewal'] !== undefined) {
    for (const id of ['agentId', 'taskId', 'attemptId']) if (!text(input[id])) return fail('invalid-payload', `Renewal requires ${id}`);
  }
  if (type === 'HeartbeatReceived' && payload['renewals'] !== undefined) {
    if (payload['renewal'] !== undefined) return fail('invalid-payload', 'Heartbeat cannot combine renewal forms');
    if (!text(input['agentId'])) return fail('invalid-payload', 'Plural renewals require agentId');
  }
  if (type === 'AgentMessageSent' && !fleetMessage(input, payload)) return fail('invalid-payload', 'Invalid fleet message');
  if (type === 'MessageAcknowledged') {
    const commander = payload['recipientId'] === 'commander';
    // The contract says commander acks omit context; recorded Relay runs (REL-018 @ ddc9d69) carry the
    // reserved commander/commander pair that commander sends use. Accept either, nothing else.
    const commanderContext = (input['machineId'] == null && input['agentId'] == null) ||
      (input['machineId'] === 'commander' && input['agentId'] === 'commander');
    if (commander ? !commanderContext :
      !text(input['machineId']) || !text(input['agentId']) || input['machineId'] !== payload['recipientId']) {
      return fail('invalid-payload', 'Invalid acknowledgement context');
    }
  }
  if (type === 'UsageReported') {
    if (compareUtcTimestamps(payload['intervalStart'] as string, payload['intervalEnd'] as string) >= 0) return fail('invalid-payload', 'Usage interval must increase');
    if (payload['source'] === 'unknown' && ['inputTokens', 'outputTokens', 'windowPercent'].some(key => payload[key] != null)) {
      return fail('invalid-payload', 'Unknown usage must not supply measurements');
    }
  }
  return { kind: 'accept', event: input as unknown as RelayEvent };
}
