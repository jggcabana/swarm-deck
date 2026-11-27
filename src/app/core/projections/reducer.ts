import { RelayEvent } from '../events/event';
import { compareUtcTimestamps, validateEvent } from '../events/validate-event';
import { Agent, AgentStatus, agentKey, Attempt, attemptKey, emptyProjection, ProjectionState, Task } from './state';

const terminal = (task: Task): boolean => ['completed', 'failed', 'cancelled'].includes(task.status);
const live = (attempt: Attempt): boolean => attempt.status === 'leased' || attempt.status === 'running';
const statuses: AgentStatus[] = ['idle', 'initializing', 'busy', 'awaiting approval', 'blocked', 'stalled', 'failed', 'offline'];
function refreshOwner(state: ProjectionState, machineId: string, agentId: string): void {
  const owner = state.agents.get(agentKey(machineId, agentId));
  if (!owner) return;
  owner.activeAttempt = [...state.attempts].find(([key, attempt]) => live(attempt) &&
    attempt.machineId === machineId && attempt.agentId === agentId && state.tasks.get(attempt.taskId)?.currentAttempt === key)?.[0];
  owner.status = owner.workerState === 'offline' ? 'offline' : owner.activeAttempt ? 'busy' : 'idle';
}

function diagnostic(state: ProjectionState, code: string, reason: string, sequence?: number): ProjectionState {
  return { ...state, diagnostics: [...state.diagnostics, { code, reason, sequence }] };
}

/** Pure replay boundary: validates before advancing; gaps require redelivery after catch-up.
 * Stream replacement discards all stream-local projections. A noninitial replacement
 * leaves an empty projection with a gap so callers can reload a consistent snapshot.
 */
export function reduceEvent(previous: ProjectionState, input: unknown): ProjectionState {
  const result = validateEvent(input);
  if (result.kind !== 'accept' && result.kind !== 'skip-unknown-event') {
    return diagnostic(previous, result.kind, result.reason);
  }
  const event = result.event;
  let state = previous;
  if (state.streamId !== event.streamId) {
    state = { ...emptyProjection(), streamId: event.streamId };
    if (previous.streamId !== null) state = diagnostic(state, 'stream-replaced', 'Stream changed; stream-local projections reset');
  }
  const idSequence = state.seenIds.get(event.eventId);
  const sequenceId = state.seenSequences.get(event.sequence);
  if (idSequence !== undefined || sequenceId !== undefined) {
    if (idSequence === event.sequence && sequenceId === event.eventId) return state;
    return { ...diagnostic(state, 'inconsistent-stream', 'Conflicting event ID or sequence; reload snapshot', event.sequence), snapshotRequired: true };
  }
  if (state.snapshotRequired) return state;
  if (event.sequence !== state.lastSequence + 1) {
    if (state.gap?.received === event.sequence) return state;
    return { ...state, gap: { expected: state.lastSequence + 1, received: event.sequence } };
  }
  if (result.kind === 'accept' && result.event.eventType === 'UsageReported') {
    const e = result.event;
    const reports = state.usage.get(agentKey(e.machineId, e.agentId)) ?? [];
    if (reports.some(r => compareUtcTimestamps(r.intervalStart, e.payload.intervalEnd) < 0 &&
      compareUtcTimestamps(e.payload.intervalStart, r.intervalEnd) < 0)) {
      return diagnostic(state, 'overlapping-usage', 'Usage intervals overlap for this agent', event.sequence);
    }
  }
  // Copy accepted data as well as state: mutating a caller's event cannot mutate a projection.
  const next = structuredClone(state);
  next.lastSequence = event.sequence;
  next.asOf = event.timestamp;
  next.seenIds.set(event.eventId, event.sequence);
  next.seenSequences.set(event.sequence, event.eventId);
  if (next.gap) next.gap = event.sequence >= next.gap.received - 1 ? null : { ...next.gap, expected: event.sequence + 1 };
  if (result.kind === 'skip-unknown-event') return diagnostic(next, result.kind, result.reason, event.sequence);
  project(next, structuredClone(result.event));
  return next;
}

function project(state: ProjectionState, event: RelayEvent): void {
  let agent: Agent | undefined;
  let task: Task | undefined;
  const taskOnly = ['TaskCreated', 'TaskPoisoned', 'TaskExpired', 'TaskRequeued', 'TaskCancelled',
    'ApprovalRequested', 'ApprovalResolved', 'PolicyViolationDetected'].includes(event.eventType);
  const taskScoped = taskOnly || event.eventType.startsWith('Task') || event.eventType === 'ResultRejected';
  // Optional correlation IDs do not by themselves announce entities or their lifecycle.
  const commanderSend = event.eventType === 'AgentMessageSent' && event.payload.senderId === 'commander';
  if (event.machineId && !taskOnly && !commanderSend && event.eventType !== 'MessageAcknowledged') {
    if (!state.machines.has(event.machineId)) state.machines.set(event.machineId, { id: event.machineId, status: 'unknown', capabilities: [] });
    if (event.agentId && event.eventType !== 'MachineRegistered' && event.eventType !== 'MachineDisconnected') {
      const key = agentKey(event.machineId, event.agentId);
      if (!state.agents.has(key)) state.agents.set(key, { id: event.agentId, machineId: event.machineId, status: 'initializing', capabilities: [] });
      agent = state.agents.get(key)!;
    }
  }
  if (event.taskId) {
    if (taskScoped && !state.tasks.has(event.taskId)) state.tasks.set(event.taskId, { id: event.taskId, status: 'queued', dependsOn: [], requiredCapabilities: [] });
    task = state.tasks.get(event.taskId);
  }
  const key = event.taskId && event.attemptId ? attemptKey(event.taskId, event.attemptId) : undefined;
  const attempt = key ? state.attempts.get(key) : undefined;
  if (attempt && event.eventType !== 'MessageAcknowledged') attempt.events.push(event);
  const current = !!attempt && live(attempt) && task?.currentAttempt === key &&
    attempt.machineId === event.machineId && attempt.agentId === event.agentId;
  const release = (status: Attempt['status']): void => {
    if (attempt && current) {
      attempt.status = status;
      attempt.finishedAt = event.timestamp;
      refreshOwner(state, attempt.machineId, attempt.agentId);
    }
  };
  const retireTask = (status: Attempt['status']): void => {
    const active = task?.currentAttempt ? state.attempts.get(task.currentAttempt) : undefined;
    if (active && live(active)) {
      active.status = status;
      active.finishedAt = event.timestamp;
      refreshOwner(state, active.machineId, active.agentId);
    }
  };
  switch (event.eventType) {
    case 'MachineRegistered': {
      const machine = state.machines.get(event.machineId)!;
      machine.name = event.payload.name;
      machine.capabilities = event.payload.capabilities;
      // Registration establishes identity; connectivity comes from heartbeats/disconnection.
      break;
    }
    case 'AgentRegistered':
      agent!.role = event.payload.role;
      agent!.runtime = event.payload.runtime;
      agent!.capabilities = event.payload.capabilities;
      agent!.leaseCapacity = event.payload.leaseCapacity ?? 1;
      if (agent!.status === 'initializing') agent!.status = 'idle';
      break;
    case 'HeartbeatReceived': {
      const machine = state.machines.get(event.machineId)!;
      machine.status = 'online';
      delete machine.reason;
      machine.lastHeartbeat = event.timestamp;
      machine.resources = { cpuPercent: event.payload.cpuPercent ?? null, ramPercent: event.payload.ramPercent ?? null,
        simulated: event.payload.simulated, asOf: event.timestamp };
      if (agent) agent.lastHeartbeat = event.timestamp;
      if (agent && event.payload.load) {
        agent.load = event.payload.load;
        agent.loadAsOf = event.timestamp;
      }
      if (current && event.payload.renewal?.leaseId === attempt!.leaseId &&
        compareUtcTimestamps(event.payload.renewal.expiresAt, attempt!.expiresAt) >= 0) {
        attempt!.expiresAt = event.payload.renewal.expiresAt;
      }
      for (const renewal of event.payload.renewals ?? []) {
        const renewalKey = attemptKey(renewal.taskId, renewal.attemptId);
        const owned = state.attempts.get(renewalKey);
        if (owned && live(owned) && state.tasks.get(renewal.taskId)?.currentAttempt === renewalKey &&
          owned.machineId === event.machineId && owned.agentId === event.agentId && owned.leaseId === renewal.leaseId &&
          compareUtcTimestamps(renewal.expiresAt, owned.expiresAt) >= 0) owned.expiresAt = renewal.expiresAt;
      }
      break;
    }
    case 'MachineDisconnected':
      Object.assign(state.machines.get(event.machineId)!, { status: 'offline', reason: event.payload.reason });
      break;
    case 'AgentStatusChanged': {
      const status = event.payload.status === 'awaiting-approval' ? 'awaiting approval' : event.payload.status;
      if (statuses.includes(status as AgentStatus)) {
        agent!.status = status as AgentStatus;
        agent!.reason = event.payload.reason;
      } else state.diagnostics.push({ code: 'unknown-agent-status', reason: `Unrecognized agent status: ${status}`, sequence: event.sequence });
      break;
    }
    case 'WorkerStateChanged':
      agent!.workerState = event.payload.state;
      agent!.reason = event.payload.reason;
      agent!.status = event.payload.state === 'offline' ? 'offline' : agent!.activeAttempt ? 'busy' : 'idle';
      break;
    case 'ControlIssued':
      state.controls.push(event);
      for (const worker of state.agents.values()) {
        if (worker.machineId === event.machineId && (!event.agentId || worker.id === event.agentId)) worker.control = event.payload;
      }
      break;
    case 'TaskCreated':
      task!.title = event.payload.title;
      task!.dependsOn = event.payload.dependsOn;
      task!.requiredCapabilities = event.payload.requiredCapabilities;
      task!.boardRef = event.payload.boardRef;
      break;
    case 'TaskAssigned': {
      if (terminal(task!) || state.attempts.has(key!)) break;
      retireTask('superseded');
      state.attempts.set(key!, { id: event.attemptId, taskId: event.taskId, machineId: event.machineId, agentId: event.agentId,
        leaseId: event.payload.leaseId, expiresAt: event.payload.expiresAt, status: 'leased', acquiredAt: event.timestamp, events: [event] });
      task!.currentAttempt = key;
      task!.status = 'leased';
      delete task!.reason;
      delete task!.progressPercent;
      delete task!.summary;
      delete task!.subagentId;
      agent!.activeAttempt = key;
      agent!.lastProgress = event.timestamp;
      agent!.status = 'busy';
      break;
    }
    case 'TaskStarted':
      if (current && attempt!.leaseId === event.payload.leaseId && !terminal(task!)) {
        attempt!.status = 'running'; task!.status = 'running';
        attempt!.lastProgress = event.timestamp; agent!.lastProgress = event.timestamp;
      }
      break;
    case 'TaskProgressReported':
      if (current && !terminal(task!)) {
        task!.summary = event.payload.summary; task!.progressPercent = event.payload.progressPercent ?? null;
        task!.subagentId = event.payload.subagentId;
        attempt!.lastProgress = event.timestamp; agent!.lastProgress = event.timestamp;
      }
      break;
    case 'TaskCompleted':
      if (current && !terminal(task!)) { task!.status = 'completed'; task!.summary = event.payload.summary; release('completed'); }
      break;
    case 'TaskFailed':
      if (current && !terminal(task!)) { task!.status = 'failed'; task!.reason = event.payload.reason; release('failed'); }
      break;
    case 'TaskLeaseExpired':
      if (current && event.payload.leaseId === attempt!.leaseId && !terminal(task!)) {
        task!.status = event.payload.willRetry ? 'queued' : 'failed'; task!.reason = 'lease-expired'; release('expired');
      }
      break;
    case 'TaskPoisoned':
      if (task!.status !== 'completed' && task!.status !== 'cancelled' && task!.reason !== 'expired') {
        task!.status = 'failed'; task!.reason = event.payload.lastReason; task!.poisonAttempts = event.payload.attempts; retireTask('failed');
      }
      break;
    case 'TaskExpired':
      if (task!.status !== 'completed' && task!.status !== 'cancelled') {
        task!.status = 'failed'; task!.reason = 'expired'; task!.deadline = event.payload.deadline; retireTask('expired');
      }
      break;
    case 'TaskRequeued':
      if (task!.status !== 'completed' && task!.status !== 'cancelled' && task!.reason !== 'expired' && task!.poisonAttempts === undefined) {
        retireTask('superseded'); task!.status = 'queued'; task!.reason = event.payload.reason;
      }
      break;
    case 'TaskCancelled':
      if (!terminal(task!)) { task!.status = 'cancelled'; task!.reason = event.payload.reason; retireTask('cancelled'); }
      break;
    case 'ResultRejected': state.rejectedResults.push(event); break;
    case 'AgentMessageSent': state.messages.push(event); break;
    case 'MessageAcknowledged':
      if (!state.acknowledgements.some(ack => ack.payload.messageId === event.payload.messageId &&
        ack.payload.recipientId === event.payload.recipientId)) state.acknowledgements.push(event);
      break;
    case 'PolicyViolationDetected': state.violations.push(event); break;
    case 'ApprovalRequested': {
      const old = state.approvals.get(event.payload.approvalId);
      if (old) break;
      state.approvals.set(event.payload.approvalId, { id: event.payload.approvalId, taskId: event.taskId,
        request: event.payload, requestedAt: event.timestamp, previousStatus: task!.status });
      if (!terminal(task!) && task!.status !== 'awaiting approval') {
        task!.approvalResumeStatus = task!.status;
        task!.status = 'awaiting approval';
      }
      break;
    }
    case 'ApprovalResolved': {
      const approval = state.approvals.get(event.payload.approvalId);
      if (!approval || approval.taskId !== event.taskId || approval.resolution) {
        state.diagnostics.push({ code: 'unmatched-approval', reason: 'Resolution has no matching pending approval', sequence: event.sequence });
        break;
      }
      approval.resolution = event.payload; approval.resolvedAt = event.timestamp;
      const pending = [...state.approvals.values()].some(a => a.taskId === event.taskId && !a.resolution);
      if (!pending && task!.status === 'awaiting approval') {
        task!.status = task!.approvalResumeStatus ?? 'queued';
        delete task!.approvalResumeStatus;
      }
      break;
    }
    case 'UsageReported': {
      const owner = agentKey(event.machineId, event.agentId);
      state.usage.set(owner, [...(state.usage.get(owner) ?? []), { ...event.payload, asOf: event.timestamp }]);
      break;
    }
  }
}
