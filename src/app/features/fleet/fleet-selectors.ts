import { agentFleet } from '../../core/projections/selectors';
import { ProjectionState } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { orUnknown, relativeTime, replayOffset, shortId, usagePercent } from '../../shared/ui/format';
import { describeStatus } from '../../shared/ui/status-label';
import { DeckViews } from '../../shared/ui/view-selectors';

export function selectFleet(state: ProjectionState, machines: DeckViews['machines']) {
  return machines.map(machine => {
    const controllers = machine.agents.map(agent => {
      const fleet = agentFleet(state, machine.id, agent.id);
      const effective = effectiveStatus(agent.status, agent.workerState, agent.usage);
      const slots = fleet.activeLeases.map(lease => ({
        ...lease, label: state.tasks.get(lease.taskId)?.boardRef ?? lease.taskId,
        href: `#/tasks?task=${encodeURIComponent(lease.taskId)}`,
        subagents: (fleet.load?.subagents ?? []).filter(subagent => subagent.taskId === lease.taskId),
      }));
      const attention = !['idle', 'busy', 'online', 'initializing'].includes(effective.state) ||
        !!effective.conflict || fleet.idleWithWork.value;
      return { ...agent, fleet, effective, slots, attention };
    });
    return { ...machine, controllers, attention: machine.status !== 'online' || controllers.some(c => c.attention) };
  });
}

export function nodeAddress(machineId: string, controllerId?: string): string {
  return controllerId === undefined ? machineId : `${machineId}/${controllerId}`;
}

export function heartbeatAge(timestamp: string | undefined, now: string | number | null): string {
  if (typeof now === 'number') return relativeTime(timestamp, now);
  if (!timestamp || !now) return 'unknown';
  return `${Math.max(0, Math.floor((Date.parse(now) - Date.parse(timestamp)) / 1000))} s ago`;
}

/** An attempt key is the JSON tuple [taskId, attemptId]; it reads "pan-103 · attempt b8a080f8", full ID in the title. */
export function attemptField(key: string): InspectorField {
  let pair: unknown;
  try { pair = JSON.parse(key); } catch { pair = null; }
  if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(part => typeof part === 'string')) return { label: 'Active attempt', value: shortId(key), title: key };
  const [task, attempt] = pair as [string, string];
  return { label: 'Active attempt', value: `${task} · attempt ${shortId(attempt)}`, title: `${task} · attempt ${attempt}` };
}

/** One inspector row: a sentence-case label, the value read aloud, and the full value when the shown one is shortened. */
export interface InspectorField { readonly label: string; readonly value: string; readonly title?: string }
type FleetMachine = ReturnType<typeof selectFleet>[number];
type FleetController = FleetMachine['controllers'][number];

/** The explicit, ordered inspector fields for a machine or one of its controllers. Replay keeps origin offsets; live uses the supplied wall clock. */
export function inspectorFields(machine: FleetMachine, agent: FleetController | undefined, origin: string | null, now?: number): InspectorField[] {
  const at = (time: string | null | undefined): string => time ? now === undefined ? replayOffset(time, origin) : relativeTime(time, now) : 'unknown';
  const id = (label: string, value: string | null | undefined): InspectorField =>
    ({ label, value: shortId(value), ...(value && shortId(value) !== value ? { title: value } : {}) });
  if (!agent) {
    const progress = machine.controllers.map(c => c.lastProgress).filter((p): p is string => !!p).sort().at(-1);
    return [
      { label: 'Name', value: orUnknown(machine.name ?? machine.id) },
      ...(machine.name && machine.name !== machine.id ? [id('Machine ID', machine.id)] : []),
      { label: 'Status', value: describeStatus(machine.status).word },
      ...(machine.reason ? [{ label: 'Reason', value: machine.reason }] : []),
      { label: 'Last heartbeat', value: at(machine.lastHeartbeat) },
      { label: 'Last progress', value: at(progress) },
      { label: 'Capabilities', value: machine.capabilities.join(', ') || 'none' },
      { label: 'Resources', value: `CPU ${usagePercent(machine.resources?.cpuPercent)} · RAM ${usagePercent(machine.resources?.ramPercent)}${machine.resources?.simulated ? ' (simulated)' : ''}` },
      { label: 'Resources as of', value: at(machine.resources?.asOf) },
    ];
  }
  return [
    { label: 'Machine', value: orUnknown(machine.name ?? machine.id) },
    { label: 'Role', value: orUnknown(agent.role) },
    { label: 'Runtime', value: orUnknown(agent.runtime) },
    { label: 'Status', value: describeStatus(agent.effective.state).word },
    ...(agent.workerState && agent.workerState !== agent.effective.state ? [{ label: 'Worker state', value: describeStatus(agent.workerState).word }] : []),
    ...(agent.reason ? [{ label: 'Reason', value: agent.reason }] : []),
    { label: 'Lease capacity', value: `${agent.slots.length} of ${agent.fleet.leaseCapacity} leases held` },
    { label: 'New leases', value: agent.newLeases },
    { label: 'Capabilities', value: agent.capabilities.join(', ') || 'none' },
    { label: 'Last heartbeat', value: at(agent.lastHeartbeat) },
    { label: 'Last progress', value: at(agent.lastProgress) },
    { label: 'Usage', value: `${usagePercent(agent.usage.windowPercent)} of window · ${agent.usage.source} · ${agent.usage.freshness}` },
    { label: 'Usage as of', value: at(agent.usage.asOf) },
    { label: 'Usage resets', value: at(agent.usage.resetsAt) },
    { label: 'Usage conflict', value: agent.effective.conflict ?? 'none' },
    { label: 'Tokens', value: `in ${orUnknown(agent.usage.inputTokens)} · out ${orUnknown(agent.usage.outputTokens)}` },
    { label: 'Reported load', value: `${orUnknown(agent.load?.activeSubagents)} sub-agents · ${orUnknown(agent.load?.assignedTasks)} tasks · as of ${at(agent.loadAsOf)}` },
    ...(agent.activeAttempt ? [attemptField(agent.activeAttempt)] : []),
    ...agent.slots.map(slot => ({ label: `Lease for ${slot.label}`,
      value: `lease ${shortId(slot.leaseId)}, attempt ${shortId(slot.id)}, expires ${at(slot.expiresAt)}`, title: `lease ${slot.leaseId}, attempt ${slot.id}` })),
    ...(agent.load?.subagents ?? []).map(sub => ({ label: `Sub-agent ${shortId(sub.subagentId)}`, value: `${sub.runtime} · task ${sub.taskId} · ${sub.state}`,
      ...(shortId(sub.subagentId) !== sub.subagentId ? { title: sub.subagentId } : {}) })),
  ];
}
