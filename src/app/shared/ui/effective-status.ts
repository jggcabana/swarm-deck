import { WorkerState } from '../../core/events/event';
import { AgentStatus } from '../../core/projections/state';
import { StatusState } from './status-label';

export interface UsageReading { readonly windowPercent: number | null; readonly source: string }
export interface EffectiveStatus {
  /** The one state every view shows for this controller. */
  readonly state: StatusState;
  /** Set when the worker state and the last usage report disagree; both are named, neither is hidden. */
  readonly conflict: string | null;
}

/**
 * Worker state outranks idle and busy, so an exhausted, paused, draining or offline worker never reads as healthy.
 * Order: offline, exhausted, failed, stalled, paused/draining, awaiting approval/blocked, then the controller status.
 */
export function effectiveStatus(status: AgentStatus, workerState: WorkerState | undefined, usage?: UsageReading): EffectiveStatus {
  const state: StatusState =
    status === 'offline' || workerState === 'offline' ? 'offline' :
    workerState === 'exhausted' ? 'exhausted' :
    status === 'failed' ? 'failed' :
    status === 'stalled' ? 'stalled' :
    workerState === 'paused' || workerState === 'draining' ? workerState :
    status;
  return { state, conflict: usageConflict(workerState, usage) };
}

function usageConflict(workerState: WorkerState | undefined, usage: UsageReading | undefined): string | null {
  const percent = usage?.windowPercent;
  if (percent == null || !Number.isFinite(percent)) return null;
  const reading = `last usage report ${formatPercent(percent)} (${usage!.source})`;
  if (workerState === 'exhausted' && percent < 100) return `Worker reports exhausted; ${reading}`;
  if (percent >= 100 && workerState !== 'exhausted') return `Usage window full; worker reports ${workerState ?? 'no worker state'}; ${reading}`;
  return null;
}

function formatPercent(value: number): string {
  return `${value < 1 ? Number(value.toPrecision(2)) : Math.round(value)} %`;
}
