import { computed, signal } from '@angular/core';
import { reduceEvent } from '../../core/projections/reducer';
import { emptyProjection } from '../../core/projections/state';
import { browserClock, EventTransport, ReplayClock, TransportObserver, TransportSnapshot } from '../../core/transports/event-transport';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { parseScenario, Scenario } from './scenario';

export interface ReplayPosition { cursor: number; state: ReplayViewState }
/** The same pure step powers both manual and timed playback. */
export function stepReplay(position: ReplayPosition, scenario: Scenario): ReplayPosition {
  const event = scenario.events[position.cursor];
  if (!event) return position;
  const { timeline: previousTimeline = [], ...projection } = position.state;
  const state = reduceEvent(projection, event);
  // Only accepted events enter the feed, under the same ordered watermark as the reducer.
  const timeline = state.lastSequence === event.sequence && state.seenIds.get(event.eventId) === event.sequence
    ? [...previousTimeline, structuredClone(event)] : previousTimeline;
  return { cursor: position.cursor + 1, state: { ...state, timeline } };
}

export class ReplaySource implements EventTransport {
  private readonly checkpoints = new Map<number, ReplayPosition>([[0, { cursor: 0, state: emptyProjection() }]]);
  private readonly scenario: Scenario;
  private readonly position = signal<ReplayPosition>({ cursor: 0, state: emptyProjection() });
  private readonly mode = signal<'paused' | 'playing' | 'ended'>('paused');
  private readonly rate = signal<1 | 2 | 5>(1);
  private readonly link = signal<'connected' | 'closed'>('connected');
  private readonly observers = new Set<TransportObserver>();
  private timer: unknown;
  private generation = 0;
  private remaining = 0;
  private scheduledAt = 0;
  readonly connection = this.link.asReadonly();
  readonly playback = this.mode.asReadonly();
  readonly speed = this.rate.asReadonly();
  /** Read-only by convention, like reducer selector inputs. Clone only at transport boundaries. */
  readonly projection = computed(() => this.position().state);
  readonly cursor = computed(() => this.position().cursor);
  readonly sourceLabel: string;
  readonly synthetic: boolean;
  readonly total: number;
  /** Timestamp of event #1, the origin of replay-relative time. */
  readonly origin: string;
  /** Relay commit of a recorded run, or null for synthetic or unattributed files. */
  readonly commit: string | null;

  constructor(scenario: Scenario, private readonly clock: ReplayClock = browserClock) {
    this.scenario = parseScenario(scenario);
    this.sourceLabel = this.scenario.metadata.label;
    this.synthetic = this.scenario.metadata.synthetic;
    this.total = this.scenario.events.length;
    this.origin = this.scenario.events[0].timestamp;
    const commit = this.scenario.metadata.source?.commit;
    this.commit = typeof commit === 'string' && /^[0-9a-f]{7,40}$/.test(commit) ? commit : null;
    this.remaining = this.nextDelay();
  }

  snapshot(): TransportSnapshot {
    return { streamId: this.scenario.events[0].streamId, watermark: this.position().state.lastSequence,
      state: structuredClone(this.position().state) };
  }

  subscribe(afterSequence: number, observer: TransportObserver): () => void {
    if (this.connection() === 'closed') throw new Error('Replay is closed');
    if (!Number.isSafeInteger(afterSequence) || afterSequence < 0 || afterSequence > this.cursor()) {
      throw new Error('Invalid subscription watermark');
    }
    for (const event of this.scenario.events.slice(afterSequence, this.cursor())) observer.next(structuredClone(event));
    this.observers.add(observer);
    return () => { this.observers.delete(observer); };
  }

  play(): void {
    if (this.connection() === 'closed' || this.mode() !== 'paused') return;
    this.mode.set('playing');
    this.schedule();
  }
  pause(): void {
    if (this.mode() !== 'playing') return;
    this.remaining = Math.max(0, this.remaining - (this.clock.now() - this.scheduledAt) * this.rate());
    this.cancelTimer();
    this.mode.set('paused');
  }
  step(): void {
    if (this.connection() === 'closed' || this.mode() === 'ended') return;
    this.pause();
    this.advance();
  }
  reset(): void {
    if (this.connection() === 'closed') return;
    this.cancelTimer();
    this.checkpoints.clear();
    this.checkpoints.set(0, { cursor: 0, state: emptyProjection() });
    this.position.set({ cursor: 0, state: emptyProjection() });
    this.mode.set('paused');
    this.remaining = this.nextDelay();
    for (const observer of [...this.observers]) observer.reset(this.snapshot());
  }
  /** Pauses and folds stepReplay() from the nearest cached position, isolated from public projections. */
  seek(cursor: number): void {
    if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > this.total) throw new RangeError('Invalid replay cursor');
    if (this.connection() === 'closed') return;
    this.cancelTimer();
    let checkpoint = Math.floor(cursor / 25) * 25;
    while (!this.checkpoints.has(checkpoint)) checkpoint -= 25;
    let position = structuredClone(this.checkpoints.get(checkpoint)!);
    while (position.cursor < cursor) position = this.fold(position);
    this.position.set(position);
    this.mode.set(cursor === this.total ? 'ended' : 'paused');
    this.remaining = this.nextDelay();
    for (const observer of [...this.observers]) observer.reset(this.snapshot());
  }
  setSpeed(speed: 1 | 2 | 5): void {
    if (![1, 2, 5].includes(speed)) throw new Error('Unsupported replay speed');
    const playing = this.mode() === 'playing';
    this.pause();
    this.rate.set(speed);
    if (playing) this.play();
  }
  close(): void {
    this.pause();
    this.cancelTimer();
    this.link.set('closed');
    this.observers.clear();
  }
  private nextDelay(): number {
    const cursor = this.cursor();
    if (cursor === 0 || cursor === this.total) return 0;
    const delay = Date.parse(this.scenario.events[cursor].timestamp) - Date.parse(this.scenario.events[cursor - 1].timestamp);
    return Number.isFinite(delay) ? Math.max(0, delay) : 0;
  }
  private advance(): void {
    const event = this.scenario.events[this.cursor()];
    if (!event) return;
    this.position.set(this.fold(this.position()));
    this.remaining = this.nextDelay();
    if (this.cursor() === this.total) this.mode.set('ended');
    for (const observer of [...this.observers]) observer.next(structuredClone(event));
  }
  private fold(position: ReplayPosition): ReplayPosition {
    const next = stepReplay(position, this.scenario);
    if (next.cursor % 25 === 0) this.checkpoints.set(next.cursor, structuredClone(next));
    return next;
  }
  private cancelTimer(): void {
    ++this.generation;
    if (this.timer !== undefined) this.clock.cancel(this.timer);
    this.timer = undefined;
  }
  private schedule(): void {
    const generation = this.generation;
    this.scheduledAt = this.clock.now();
    this.timer = this.clock.schedule(() => {
      if (generation !== this.generation || this.mode() !== 'playing') return;
      this.timer = undefined;
      this.advance();
      if (this.mode() === 'playing') this.schedule();
    }, this.remaining / this.rate());
  }
}
