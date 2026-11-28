import { agentStatus, agentUsage, fleetUsage, ReplayClock } from '../../core/projections/selectors';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { replayOffset, usagePercent } from '../../shared/ui/format';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { compareUtcTimestamps } from '../../core/events/validate-event';

export interface UsagePoint { value: number | null; timestamp: string; sequence: number }
export const plotY = (value: number) => 140 - Math.max(0, Math.min(100, value)) * 1.16;
export function seriesGeometry(points: readonly UsagePoint[], origin: string | null, end: string | null) {
  const start = origin ? Date.parse(origin) : 0;
  const span = Math.max(1, end ? Date.parse(end) - start : 1);
  const x = (timestamp: string) => 36 + Math.max(0, Math.min(1, (Date.parse(timestamp) - start) / span)) * 364;
  let path = '', previous = false;
  const plotted = points.map(point => ({ ...point, x: x(point.timestamp), y: point.value === null ? null : plotY(point.value) }));
  for (const point of plotted) {
    if (point.y === null) { if (previous) path += ` H${point.x}`; previous = false; continue; }
    path += previous ? ` H${point.x} V${point.y}` : ` M${point.x},${point.y}`;
    previous = true;
  }
  if (previous) path += ' H400';
  return { points: plotted, path: path.trim(), x };
}
/** Usage series name their exhaustion onsets; resource series (no `onsets`) say nothing about exhaustion. */
export function seriesSummary(points: readonly UsagePoint[], onsets?: readonly { sequence: number }[]) {
  const values = points.flatMap(p => p.value === null ? [] : [p.value]);
  const range = `Minimum ${values.length ? Math.min(...values) + '%' : 'unknown'}; maximum ${values.length ? Math.max(...values) + '%' : 'unknown'}; current ${points.at(-1)?.value == null ? 'unknown' : points.at(-1)!.value + '%'}`;
  return onsets ? `${range}; exhaustion onset ${onsets.length ? onsets.map(o => '#' + o.sequence).join(', ') : 'none recorded'}.` : `${range}.`;
}
export function selectUsage(state: ReplayViewState, clock: ReplayClock, origin: string | null) {
  const timeline = state.timeline ?? [];
  const controllers = [...state.agents.values()].map(agent => {
    const events = timeline.filter(e => e.machineId === agent.machineId && e.agentId === agent.id);
    const reports = events.filter(e => e.eventType === 'UsageReported');
    const points: UsagePoint[] = reports.map(e => ({ value: e.payload.windowPercent ?? null, timestamp: e.payload.intervalEnd, sequence: e.sequence }))
      .sort((a, b) => compareUtcTimestamps(a.timestamp, b.timestamp) || a.sequence - b.sequence);
    let full = false, exhausted = false;
    const onsets = events.flatMap(e => {
      let onset = false;
      if (e.eventType === 'WorkerStateChanged') { onset = e.payload.state === 'exhausted' && !exhausted; exhausted = e.payload.state === 'exhausted'; }
      if (e.eventType === 'UsageReported') { onset = (e.payload.windowPercent ?? -1) >= 100 && !full; full = (e.payload.windowPercent ?? -1) >= 100; }
      return onset ? [{ sequence: e.sequence, timestamp: e.timestamp, label: e.eventType === 'WorkerStateChanged' ? 'Worker exhausted' : 'Usage full' }] : [];
    });
    const usage = agentUsage(state, agent.machineId, agent.id, clock);
    const geometry = seriesGeometry(points, origin, state.asOf);
    return { ...agent, usage, effective: effectiveStatus(agentStatus(state, agent, clock), agent.workerState, usage), points, geometry,
      onsets: onsets.map(onset => ({ ...onset, x: geometry.x(onset.timestamp) })), summary: seriesSummary(points, onsets) };
  });
  const machines = [...state.machines.values()].map(machine => ({ ...machine,
    series: (['cpuPercent', 'ramPercent'] as const).map(field => {
      const points: UsagePoint[] = timeline.filter(e => e.eventType === 'HeartbeatReceived').filter(e => e.machineId === machine.id)
        .map(e => ({ value: e.payload[field] ?? null, timestamp: e.timestamp, sequence: e.sequence }));
      return { field, value: machine.resources?.[field] ?? null, ...seriesGeometry(points, origin, state.asOf) };
    }) }));
  return { fleet: fleetUsage(state, clock), controllers, machines, hasReports: controllers.some(c => c.points.length > 0),
    exhausted: controllers.filter(c => c.effective.state === 'exhausted').length };
}
export const pointLabel = (point: UsagePoint, origin: string | null) => `${usagePercent(point.value)} · #${point.sequence} · ${replayOffset(point.timestamp, origin)}`;
export const usageNumber = (value: number | null | undefined) => value == null ? 'unknown' : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
export { usagePercent } from '../../shared/ui/format';
