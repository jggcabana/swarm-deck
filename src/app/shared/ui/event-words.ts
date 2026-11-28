import { EventType } from '../../core/events/event';

/** The one humaniser for event types. Wire type names appear only in an expanded event's detail. */
export const EVENT_WORDS: Readonly<Record<EventType, string>> = {
  MachineRegistered: 'Machine registered', AgentRegistered: 'Controller registered', HeartbeatReceived: 'Heartbeat received',
  MachineDisconnected: 'Machine disconnected', AgentStatusChanged: 'Controller changed state', WorkerStateChanged: 'Worker changed state',
  ControlIssued: 'Control issued', TaskCreated: 'Task created', TaskAssigned: 'Lease assigned', TaskStarted: 'Task started',
  TaskProgressReported: 'Progress reported', TaskCompleted: 'Task completed', TaskFailed: 'Task failed', TaskPoisoned: 'Task stopped after repeated failures',
  TaskExpired: 'Task expired', ResultRejected: 'Result rejected', TaskLeaseExpired: 'Lease expired', TaskRequeued: 'Task requeued',
  TaskCancelled: 'Task cancelled', AgentMessageSent: 'Message sent', MessageAcknowledged: 'Message acknowledged',
  ApprovalRequested: 'Approval requested', ApprovalResolved: 'Approval resolved', PolicyViolationDetected: 'Policy violated', UsageReported: 'Usage reported',
};

/** Unknown types are split into words rather than shown as a wire name. */
export function eventWord(type: string): string {
  if (Object.hasOwn(EVENT_WORDS, type)) return EVENT_WORDS[type as EventType];
  const words = type.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
