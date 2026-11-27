import { Component, computed, input } from '@angular/core';
import { WorkerState } from '../../core/events/event';
import { AgentStatus, Attempt, MachineStatus, TaskStatus } from '../../core/projections/state';

export type StatusTone = 'in-service' | 'running' | 'warning' | 'error' | 'neutral' | 'unknown';
export type StatusState = AgentStatus | TaskStatus | MachineStatus | WorkerState | Attempt['status'];
export interface StatusDefinition { readonly word: string; readonly tone: StatusTone }

/** Every domain state has a word; the Record type fails the build when a new state is added. */
const STATUS: Readonly<Record<StatusState, StatusDefinition>> = {
  online: { word: 'In service', tone: 'in-service' },
  completed: { word: 'Completed', tone: 'in-service' },
  busy: { word: 'Running', tone: 'running' },
  running: { word: 'Running', tone: 'running' },
  initializing: { word: 'Starting', tone: 'running' },
  leased: { word: 'Leased', tone: 'running' },
  stalled: { word: 'Stalled', tone: 'warning' },
  paused: { word: 'Paused', tone: 'warning' },
  draining: { word: 'Draining', tone: 'warning' },
  blocked: { word: 'Blocked', tone: 'warning' },
  'awaiting approval': { word: 'Awaiting approval', tone: 'warning' },
  expired: { word: 'Expired', tone: 'warning' },
  exhausted: { word: 'Exhausted', tone: 'error' },
  offline: { word: 'Offline', tone: 'error' },
  failed: { word: 'Failed', tone: 'error' },
  idle: { word: 'Idle', tone: 'neutral' },
  queued: { word: 'Queued', tone: 'neutral' },
  cancelled: { word: 'Cancelled', tone: 'neutral' },
  superseded: { word: 'Superseded', tone: 'neutral' },
  unknown: { word: 'Unknown', tone: 'unknown' },
};

/** One shape per tone, so state never rests on colour alone. Drawn on a 10 px grid. */
export const STATUS_MARKS: Readonly<Record<StatusTone, string>> = {
  'in-service': 'M5 1a4 4 0 1 1 0 8a4 4 0 1 1 0-8z',
  running: 'M2 1.5L9 5L2 8.5z',
  warning: 'M5 .5L9.5 5L5 9.5L.5 5z',
  error: 'M1.5 1.5h7v7h-7z',
  neutral: 'M5 1.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z',
  unknown: 'M8.03 3.25A3.5 3.5 0 0 1 8.03 6.75M6.75 8.03A3.5 3.5 0 0 1 3.25 8.03M1.97 6.75A3.5 3.5 0 0 1 1.97 3.25M3.25 1.97A3.5 3.5 0 0 1 6.75 1.97',
};

/** Missing or unrecognised states read as Unknown; they never borrow a healthy word. */
export function describeStatus(state: string | null | undefined): StatusDefinition {
  return state != null && Object.hasOwn(STATUS, state) ? STATUS[state as StatusState] : STATUS.unknown;
}

@Component({
  selector: 'app-status-label',
  host: { class: 'status-label', '[attr.data-tone]': 'status().tone', '[attr.data-state]': 'state() ?? "unknown"' },
  template: `<svg viewBox="0 0 10 10" aria-hidden="true"><path [attr.d]="mark()" /></svg><span>{{ status().word }}</span>`,
  styles: `
    :host { --tone: var(--state-unknown); display: inline-flex; align-items: center; gap: var(--space-1);
      color: var(--tone); font-weight: var(--weight-semibold); white-space: nowrap; }
    :host([data-tone=in-service]) { --tone: var(--state-in-service); }
    :host([data-tone=running]) { --tone: var(--state-running); }
    :host([data-tone=warning]) { --tone: var(--state-warning); }
    :host([data-tone=error]) { --tone: var(--state-error); }
    :host([data-tone=neutral]) { --tone: var(--ink-2); }
    svg { flex: none; inline-size: .625rem; block-size: .625rem; }
    path { fill: currentColor; }
    :host([data-tone=neutral]) path, :host([data-tone=unknown]) path { fill: none; stroke: currentColor; stroke-width: 1.5; }
  `,
})
export class StatusLabel {
  readonly state = input.required<string | null | undefined>();
  protected readonly status = computed(() => describeStatus(this.state()));
  protected readonly mark = computed(() => STATUS_MARKS[this.status().tone]);
}
