import { agentFleet } from '../../core/projections/selectors';
import { ProjectionState } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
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

export function heartbeatAge(timestamp: string | undefined, now: string | null): string {
  if (!timestamp || !now) return 'unknown';
  return `${Math.max(0, Math.floor((Date.parse(now) - Date.parse(timestamp)) / 1000))} s ago`;
}
