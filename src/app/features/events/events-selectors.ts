import { EventType, RelayEvent } from '../../core/events/event';
import { identity } from '../../shared/ui/format';

export const EVENT_GROUPS = ['Fleet', 'Tasks and leases', 'Messages', 'Usage', 'Policy'] as const;
export const EVENT_WORDS: Record<EventType, string> = {
  MachineRegistered: 'Machine registered', AgentRegistered: 'Controller registered', HeartbeatReceived: 'Heartbeat received',
  MachineDisconnected: 'Machine disconnected', AgentStatusChanged: 'Controller changed state', WorkerStateChanged: 'Worker changed state',
  ControlIssued: 'Control issued', TaskCreated: 'Task created', TaskAssigned: 'Lease assigned', TaskStarted: 'Task started',
  TaskProgressReported: 'Progress reported', TaskCompleted: 'Task completed', TaskFailed: 'Task failed', TaskPoisoned: 'Task stopped after repeated failures',
  TaskExpired: 'Task expired', ResultRejected: 'Result rejected', TaskLeaseExpired: 'Lease expired', TaskRequeued: 'Task requeued',
  TaskCancelled: 'Task cancelled', AgentMessageSent: 'Message sent', MessageAcknowledged: 'Message acknowledged',
  ApprovalRequested: 'Approval requested', ApprovalResolved: 'Approval resolved', PolicyViolationDetected: 'Policy violated', UsageReported: 'Usage reported',
};
export function eventGroup(type: EventType): string {
  return type === 'UsageReported' ? 'Usage' : type.includes('Message') ? 'Messages' :
    type.startsWith('Policy') || type.startsWith('Approval') ? 'Policy' :
    type.startsWith('Task') || type === 'ResultRejected' ? 'Tasks and leases' : 'Fleet';
}
export function eventSeverity(type: EventType): 'Error' | 'Warning' | 'Routine' {
  return ['TaskFailed', 'TaskPoisoned', 'PolicyViolationDetected', 'MachineDisconnected'].includes(type) ? 'Error' :
    ['TaskExpired', 'TaskLeaseExpired', 'ResultRejected', 'ApprovalRequested', 'ApprovalResolved'].includes(type) ? 'Warning' : 'Routine';
}
export const isTelemetry = (event: RelayEvent) => event.eventType === 'HeartbeatReceived' || event.eventType === 'UsageReported';

/** Human verbs belong in this view; wire type names remain in the expanded event. */
export function describeEvent(event: RelayEvent): string {
  const p = event.payload;
  const detail = 'summary' in p ? p.summary : 'reason' in p && p.reason ? p.reason : 'title' in p ? p.title :
    'state' in p ? p.state : 'status' in p ? p.status : 'name' in p ? p.name : 'action' in p ? `${p.action} by ${p.operatorId}` : '';
  const where = event.machineId && event.agentId ? identity(event.machineId, event.agentId) : event.machineId ?? event.agentId ?? '';
  const subject = [where && `on ${where}`, event.taskId && `for ${event.taskId}`].filter(Boolean).join(' ');
  const extra = event.eventType === 'TaskLeaseExpired' ? (event.payload.willRetry ? '; retry allowed' : '; retry not allowed') : '';
  return `${EVENT_WORDS[event.eventType]}${subject ? ` ${subject}` : ''}${detail ? `: ${detail}` : ''}${extra}`;
}

export interface EventFilters { group: string; type: string; machine: string; agent: string; task: string }
export function filterEvents(events: readonly RelayEvent[], filters: EventFilters) {
  return events.filter(e => (!filters.group || eventGroup(e.eventType) === filters.group) &&
    (!filters.type || e.eventType === filters.type) && (!filters.machine || e.machineId === filters.machine) &&
    (!filters.agent || e.agentId === filters.agent) && (!filters.task || e.taskId?.toLowerCase().includes(filters.task.toLowerCase())));
}
export function eventWindow<T>(rows: readonly T[], requested: number) {
  const size = rows.length > 500 ? 100 : 500;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.max(0, Math.min(requested, pages - 1));
  return { rows: rows.slice(page * size, (page + 1) * size), page, pages, start: rows.length ? page * size + 1 : 0,
    end: Math.min((page + 1) * size, rows.length) };
}
export function payloadFields(value: unknown, prefix = ''): [string, string][] {
  if (value !== null && typeof value === 'object' && Object.keys(value).length) {
    return Object.entries(value).flatMap(([key, child]) => payloadFields(child, prefix ? `${prefix}.${key}` : key));
  }
  return [[prefix || 'payload', value == null ? 'unknown' : typeof value === 'object' ? 'empty' : String(value)]];
}
export const entityHref = (kind: 'machine' | 'agent' | 'task', event: RelayEvent) => kind === 'task'
  ? `#/tasks?task=${encodeURIComponent(event.taskId ?? '')}`
  : `#/fleet?node=${encodeURIComponent(kind === 'agent' ? `${event.machineId}/${event.agentId}` : event.machineId ?? '')}`;
