import { computed, signal } from '@angular/core';
import { reduceEvent } from '../../core/projections/reducer';
import { RelayEvent } from '../../core/events/event';
import { emptyProjection, ProjectionState } from '../../core/projections/state';
import { browserClock, EventTransport, ReplayClock, TransportObserver, TransportSnapshot } from '../../core/transports/event-transport';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { parseScenario, Scenario } from './scenario';

/**
 * A replay position: the reducer state after `cursor` events, and how many of them were accepted. `length` is a prefix
 * of the source's shared, append-only timeline, so positions and checkpoints never copy the event history.
 */
export interface ReplayPosition { cursor: number; state: ProjectionState; length: number }
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
const START = (): ReplayPosition => ({ cursor: 0, state: emptyProjection(), length: 0 });

export class ReplaySource implements EventTransport {
  readonly kind = 'replay' as const;
  private readonly checkpoints = new Map<number, ReplayPosition>([[0, START()]]);
  private readonly scenario: Scenario;
  /** Accepted events in order. The scenario is fixed, so entry i is the same whichever path reached it. */
  private readonly timeline: RelayEvent[] = [];
  /** The cursor at which each sequence was accepted, recorded by fold(). */
  private readonly acceptedAt = new Map<number, number>();
  private readonly position = signal<ReplayPosition>(START());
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
  readonly projection = computed<ReplayViewState>(() => {
    const { state, length } = this.position();
    return { ...state, timeline: this.timeline.slice(0, length) };
  });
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
      state: structuredClone(this.projection()) };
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
    this.checkpoints.set(0, START());
    this.position.set(START());
    this.mode.set('paused');
    this.remaining = this.nextDelay();
    for (const observer of [...this.observers]) observer.reset(this.snapshot());
  }
  /** Pauses and folds from the nearest cached position, isolated from public projections. */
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
  /**
   * Moves to the cursor where event `sequence` was accepted: the one sequence-to-cursor mapping. A sequence not folded
   * yet is found by folding ahead from the furthest checkpoint; one the run never accepts is ignored.
   */
  seekToSequence(sequence: number): void {
    if (!this.acceptedAt.has(sequence)) {
      let position = structuredClone(this.checkpoints.get(Math.max(...this.checkpoints.keys()))!);
      while (!this.acceptedAt.has(sequence) && position.cursor < this.total) position = this.fold(position);
    }
    const cursor = this.acceptedAt.get(sequence);
    if (cursor !== undefined) this.seek(cursor);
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
  /** Drawing only: never folds, publishes events or changes the authoritative cursor. */
  drawingPosition(): { cursor: number; time: number } {
    const cursor = this.cursor(), delay = this.nextDelay();
    const spent = this.mode() === 'playing' ? Math.max(0, this.clock.now() - this.scheduledAt) * this.rate() : 0;
    const fraction = delay > 0 ? Math.min(1, Math.max(0, 1 - (this.remaining - spent) / delay)) : 0;
    const time = Date.parse(this.scenario.events[Math.max(0, cursor - 1)].timestamp);
    return { cursor: Math.min(this.total, cursor + fraction), time: time + fraction * delay };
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
  /** The one pure step behind manual, timed and seek playback. Checkpoints clone the state only, never the timeline. */
  private fold(position: ReplayPosition): ReplayPosition {
    const event = this.scenario.events[position.cursor];
    if (!event) return position;
    const state = reduceEvent(position.state, event);
    let length = position.length;
    // Only accepted events enter the feed, under the same ordered watermark as the reducer.
    if (state.lastSequence === event.sequence && state.seenIds.get(event.eventId) === event.sequence) {
      // Frozen: every projection shares these events, so none may change them.
      if (this.timeline.length === length) this.timeline.push(deepFreeze(structuredClone(event)));
      length++;
      if (!this.acceptedAt.has(event.sequence)) this.acceptedAt.set(event.sequence, position.cursor + 1);
    }
    const next = { cursor: position.cursor + 1, state, length };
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
