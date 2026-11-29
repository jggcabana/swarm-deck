import { readFileSync } from 'node:fs';
import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RelayEvent } from '../../core/events/event';
import { selectViews } from '../../shared/ui/view-selectors';
import { validateEvent } from '../../core/events/validate-event';
import { agentKey, attemptKey } from '../../core/projections/state';
import { ReplayClock, TransportSnapshot } from '../../core/transports/event-transport';
import { PlatformLocation } from '@angular/common';
import { MockPlatformLocation } from '@angular/common/testing';
import { DeckState } from '../../app.state';
import { DOCK_CHOICE, ServiceDock } from './service-dock';
import { ReplayPosition, ReplaySource } from './replay-source';
import { loadScenario, parseScenario } from './scenario';
import { selectIncidents } from './incidents';
import { clusterStops, UNMEASURED_WIDTH } from './route-strip';
import { STATUS_MARKS } from '../../shared/ui/status-label';
import { replayOffset } from '../../shared/ui/format';

class FakeClock implements ReplayClock {
  time = 0;
  id = 0;
  jobs = new Map<number, { at: number; callback: () => void }>();
  now(): number { return this.time; }
  schedule(callback: () => void, delayMs: number): number {
    const id = ++this.id;
    this.jobs.set(id, { at: this.time + delayMs, callback });
    return id;
  }
  cancel(handle: unknown): void { this.jobs.delete(handle as number); }
  advance(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      const next = [...this.jobs.entries()].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next || next[1].at > end) break;
      this.time = next[1].at;
      this.jobs.delete(next[0]);
      next[1].callback();
    }
    this.time = end;
  }
}
const rawScenario = (): unknown => JSON.parse(readFileSync('public/demo/scenario.json', 'utf8'));
const scenario = () => parseScenario(rawScenario());
const finish = (source: ReplaySource): void => { while (source.playback() !== 'ended') source.step(); };

const timingScenario = () => parseScenario({
  metadata: { label: 'Synthetic transport clock fixture', synthetic: true },
  events: [
    { eventType: 'MachineRegistered', payload: { name: 'Clock fixture', capabilities: [] } },
    { eventType: 'AgentRegistered', agentId: 'clock', payload: { role: 'clock', runtime: 'synthetic', capabilities: [] } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
    { eventType: 'AgentStatusChanged', agentId: 'clock', payload: { status: 'idle' } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
    { eventType: 'HeartbeatReceived', payload: { simulated: true } },
  ].map((event, i) => ({ ...event, schemaVersion: 1, streamId: 'clock-fixture', eventId: `clock-${i + 1}`,
    sequence: i + 1, machineId: 'clock-machine', timestamp: `2026-01-01T00:00:0${[0, 0, 0, 1, 1, 1, 2, 3, 4][i]}Z` })),
});

describe('static synthetic scenario', () => {
  it('validates every event against DCK-001 and represents the recovery story', () => {
    const data = scenario();
    expect(data.metadata.synthetic).toBe(true);
    expect(data.metadata.label).toContain('Synthetic');
    for (const event of data.events) expect(validateEvent(event).kind).toBe('accept');
    const source = new ReplaySource(data);
    const milestones = new Set<string>();
    const completed = new Set<string>();
    const exhausted = new Set<string>();
    const registered = new Map<string, string[]>();
    const dependencies = new Map<string, string[]>();
    const requirements = new Map<string, string[]>();
    let messages = 0;
    for (const event of data.events) {
      if (event.eventType === 'AgentRegistered') registered.set(agentKey(event.machineId, event.agentId), event.payload.capabilities);
      if (event.eventType === 'TaskCreated') {
        dependencies.set(event.taskId, event.payload.dependsOn);
        requirements.set(event.taskId, event.payload.requiredCapabilities);
      }
      if (event.eventType === 'WorkerStateChanged' && event.payload.state === 'exhausted') exhausted.add(agentKey(event.machineId, event.agentId));
      if (event.eventType === 'TaskAssigned') {
        const owner = agentKey(event.machineId, event.agentId);
        expect(exhausted.has(owner)).toBe(false);
        expect(dependencies.get(event.taskId)!.every(id => completed.has(id))).toBe(true);
        expect(requirements.get(event.taskId)!.every(cap => registered.get(owner)!.includes(cap))).toBe(true);
      }
      if (event.eventType === 'TaskCompleted') completed.add(event.taskId);
      if (event.eventType === 'AgentMessageSent') messages++;
      source.step();
      const state = source.snapshot().state;
      const views = selectViews(source.projection());
      expect(state.diagnostics).toEqual([]);
      expect(state.gap).toBeNull();
      // Every consumed original event remains readable, including before the first message.
      expect(views.communications).toHaveLength(event.sequence);
      expect(views.communications.at(-1)?.summary.trim().length).toBeGreaterThan(0);
      if (event.eventId === 'qa-stall-heartbeat') {
        const laptop = views.machines.find(m => m.id === 'attic-laptop')!;
        expect(laptop.status).toBe('online');
        expect(laptop.agents.find(a => a.id === 'recipe-tester')?.status).toBe('stalled');
        milestones.add('stall');
      }
      if (state.tasks.get('pan-304')?.status === 'awaiting approval') milestones.add('approval');
    }
    const state = source.snapshot().state;
    const views = selectViews(source.projection());
    expect([...milestones].sort()).toEqual(['approval', 'stall']);
    expect([...state.machines.keys()].sort()).toEqual(['attic-laptop', 'den-tower', 'shelf-mini']);
    expect([...state.agents.values()].map(a => a.id).sort()).toEqual(['den-tower-controller', 'format-editor', 'import-reviewer', 'recipe-importer', 'recipe-sync', 'recipe-tester', 'sync-recovery']);
    expect(views.controller.stream).toBe('synthetic-fleet-controller-v1');
    expect(Object.fromEntries(views.machines.map(m => [m.id, m.status])))
      .toEqual({ 'den-tower': 'online', 'shelf-mini': 'offline', 'attic-laptop': 'online' });
    expect(Object.fromEntries(views.machines.flatMap(m => m.agents.map(a => [a.id, a.status]))))
      .toEqual({ 'den-tower-controller': 'idle', 'format-editor': 'idle', 'sync-recovery': 'idle', 'recipe-importer': 'offline', 'recipe-sync': 'offline', 'import-reviewer': 'idle', 'recipe-tester': 'idle' });
    expect(Object.fromEntries([...state.tasks.values()].map(t => [t.id, t.dependsOn])))
      .toEqual({ 'pan-301': [], 'pan-302': ['pan-301'], 'pan-303': ['pan-301', 'pan-302'],
        'pan-304': ['pan-301', 'pan-302'], 'pan-305': ['pan-303', 'pan-304'], 'pan-306': ['pan-305'] });
    expect(state.machines.get('shelf-mini')?.status).toBe('offline');
    expect(state.attempts.get(attemptKey('pan-303', 'pan-303-1'))?.status).toBe('expired');
    expect(state.attempts.get(attemptKey('pan-303', 'pan-303-2'))?.status).toBe('completed');
    expect([...completed].sort()).toEqual(['pan-301', 'pan-302', 'pan-303', 'pan-304', 'pan-305', 'pan-306']);
    expect([...state.tasks.values()].every(t => t.status === 'completed')).toBe(true);
    expect(state.agents.get(agentKey('attic-laptop', 'import-reviewer'))?.workerState).toBe('exhausted');
    expect(state.approvals.get('recipe-import-format')?.resolution?.decision).toBe('approved');
    expect(state.usage.get(agentKey('attic-laptop', 'import-reviewer'))?.[0].source).toBe('simulated');
    // Independently counted from the six-task story: two online machines, five idle survivors,
    // two offline shelf-mini agents, no pending work or approvals, and nine handoff/controller messages.
    expect(views.kpis.machines).toEqual({ online: 2, offline: 1, unknown: 0 });
    expect(views.kpis.agents).toEqual({ idle: 5, initializing: 0, busy: 0, 'awaiting approval': 0,
      blocked: 0, stalled: 0, failed: 0, offline: 2 });
    expect(views.kpis.tasks).toEqual({ queued: 0, leased: 0, running: 0, blocked: 0,
      'awaiting approval': 0, completed: 6, failed: 0, cancelled: 0 });
    expect(views.kpis.pendingApprovals).toBe(0);
    expect(views.kpis.utilization.label).toBe('0/5');
    expect(messages).toBe(9);
    expect(views.kpis.messages).toBe(9);
  });

  it('rejects invalid, unknown, gapped, duplicate, mixed-stream and backwards-time input', () => {
    expect(() => parseScenario(null)).toThrow();
    expect(() => parseScenario({ metadata: { label: 'test', synthetic: true }, events: [] })).toThrow();
    for (const mutate of [
      (events: RelayEvent[]) => { events[0].payload = {} as RelayEvent['payload']; },
      (events: RelayEvent[]) => { Object.assign(events[0], { eventType: 'FutureEvent' }); },
      (events: RelayEvent[]) => { events[1].sequence = 4; },
      (events: RelayEvent[]) => { events[1].eventId = events[0].eventId; },
      (events: RelayEvent[]) => { events[1].streamId = 'other'; },
      (events: RelayEvent[]) => { events[1].timestamp = '2025-01-01T00:00:00Z'; },
    ]) {
      const data = scenario();
      mutate(data.events);
      expect(() => parseScenario(data)).toThrow();
    }
  });

  it('loads the relative static source and reports HTTP and schema failures', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    try {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(rawScenario())));
      expect((await loadScenario()).metadata.synthetic).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith('demo/scenario.json');
      fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));
      await expect(loadScenario()).rejects.toThrow('404');
      fetchMock.mockResolvedValueOnce(new Response('{}'));
      await expect(loadScenario()).rejects.toThrow('Invalid scenario');
    } finally { fetchMock.mockRestore(); }
  });
});

describe('deterministic replay transport', () => {
  it('draws between event positions without folding, freezes on pause and preserves speed-adjusted progress', () => {
    const clock = new FakeClock(), source = new ReplaySource(timingScenario(), clock);
    const received: number[] = [];
    source.subscribe(0, { next: event => received.push(event.sequence), reset: () => undefined });
    source.play(); clock.advance(0);
    const state = source.projection();
    clock.advance(250);
    for (let i = 0; i < 20; i++) expect(source.drawingPosition().cursor).toBe(3.25);
    expect(source.projection()).toBe(state);
    expect(received).toEqual([1, 2, 3]);
    source.pause();
    const frozen = source.drawingPosition();
    clock.advance(1000);
    expect(source.drawingPosition()).toEqual(frozen);
    source.setSpeed(2); source.play(); clock.advance(125);
    expect(source.drawingPosition().cursor).toBe(3.5);
    expect(source.cursor()).toBe(3);
    clock.advance(250);
    expect(received).toEqual([1, 2, 3, 4, 5, 6]);
    expect(source.cursor()).toBe(6);
    source.close();
  });

  it('shares the immutable reducer projection between reads without cloning each update', () => {
    const source = new ReplaySource(scenario());
    source.step();
    const first = source.projection();
    expect(source.projection()).toBe(first);
    source.step();
    expect(source.projection()).not.toBe(first);
    expect(first.lastSequence).toBe(1);
    expect(source.projection().lastSequence).toBe(2);
  });

  it('never schedules a non-finite delay if timestamp parsing fails defensively', () => {
    const clock = new FakeClock();
    const source = new ReplaySource(timingScenario(), clock);
    source.step();
    const original = Date.parse;
    const parse = vi.spyOn(Date, 'parse');
    // Validation still parses normally; fail only the second parse of the next event
    // (the delay calculation after reducer validation).
    let calls = 0;
    parse.mockImplementation(value => ++calls > 1 ? NaN : original(value));
    try {
      source.step();
      source.play();
      expect([...clock.jobs.values()].every(job => Number.isFinite(job.at))).toBe(true);
    } finally { parse.mockRestore(); source.close(); }
  });

  it('resets to an empty watermark and reproduces identical event order and final state', () => {
    const source = new ReplaySource(scenario());
    const sequences: number[] = [];
    const resets: TransportSnapshot[] = [];
    source.subscribe(0, { next: event => sequences.push(event.sequence), reset: snapshot => resets.push(snapshot) });
    finish(source);
    const first = source.snapshot();
    const order = [...sequences];
    source.reset();
    expect(source.playback()).toBe('paused');
    expect(resets[0].watermark).toBe(0);
    expect(resets[0].state.tasks.size).toBe(0);
    sequences.length = 0;
    finish(source);
    expect(sequences).toEqual(order);
    expect(source.snapshot()).toEqual(first);
    source.step();
    expect(sequences).toEqual(order);
  });

  it('catches up after an exclusive snapshot watermark, delivers in order and unsubscribes', () => {
    const source = new ReplaySource(scenario());
    source.step();
    const snapshot = source.snapshot();
    source.step();
    source.step();
    const received: number[] = [];
    const unsubscribe = source.subscribe(snapshot.watermark, {
      next: event => received.push(event.sequence), reset: () => undefined,
    });
    source.step();
    expect(received).toEqual([2, 3, 4]);
    unsubscribe();
    source.step();
    expect(received).toEqual([2, 3, 4]);
    for (const watermark of [-1, 0.5, 100, NaN]) {
      expect(() => source.subscribe(watermark, { next: () => undefined, reset: () => undefined })).toThrow();
    }
  });

  it.each([1, 2, 5] as const)('plays at %ix with idempotent play and no wall-clock dependency', speed => {
    const clock = new FakeClock();
    const source = new ReplaySource(timingScenario(), clock);
    source.setSpeed(speed);
    source.play(); source.play();
    clock.advance(0);
    expect(source.cursor()).toBe(3);
    clock.advance(1000 / speed - 1);
    expect(source.cursor()).toBe(3);
    clock.advance(1);
    expect(source.cursor()).toBe(6);
    clock.advance(60000);
    expect(source.playback()).toBe('ended');
    expect(clock.jobs.size).toBe(0);
    const snapshot = source.snapshot();
    source.play();
    expect(source.snapshot()).toEqual(snapshot);
  });

  it('preserves fractional delay across pause and speed changes; step pauses and reset cancels', () => {
    const clock = new FakeClock();
    const source = new ReplaySource(timingScenario(), clock);
    source.play(); clock.advance(250); source.pause();
    clock.advance(10000);
    expect(source.cursor()).toBe(3);
    source.setSpeed(2); source.play();
    clock.advance(374); expect(source.cursor()).toBe(3);
    clock.advance(1); expect(source.cursor()).toBe(6);
    clock.advance(100); source.setSpeed(5);
    clock.advance(159); expect(source.cursor()).toBe(6);
    clock.advance(1); expect(source.cursor()).toBe(7);
    source.step();
    expect(source.playback()).toBe('paused');
    expect(source.cursor()).toBe(8);
    clock.advance(10000); expect(source.cursor()).toBe(8);
    source.play(); source.reset(); clock.advance(10000);
    expect(source.cursor()).toBe(0);
    expect(source.speed()).toBe(5);
    expect(clock.jobs.size).toBe(0);
    expect(() => source.setSpeed(3 as 1)).toThrow();
  });

  it('isolates input, snapshots and subscriber data; closes permanently', () => {
    const data = scenario();
    const clock = new FakeClock();
    const source = new ReplaySource(data, clock);
    data.events[0].sequence = 90;
    source.subscribe(0, { next: event => { event.sequence = 99; }, reset: snapshot => snapshot.state.tasks.clear() });
    source.step();
    const snapshot = source.snapshot();
    snapshot.state.machines.clear();
    expect(source.snapshot().state.machines.size).toBe(1);
    expect(source.snapshot().watermark).toBe(1);
    source.play(); source.close(); clock.advance(100000);
    expect(source.connection()).toBe('closed');
    expect(source.cursor()).toBe(1);
    source.reset(); source.step(); source.play();
    expect(source.cursor()).toBe(1);
    expect(clock.jobs.size).toBe(0);
    expect(() => source.subscribe(0, { next: () => undefined, reset: () => undefined })).toThrow('closed');
  });
});

describe('replay seek', () => {
  const recorded = (file: string) => parseScenario(JSON.parse(readFileSync(`public/demo/${file}`, 'utf8')));

  it('folds at most 24 events from warm checkpoints, isolates cached maps and clears them on reset', () => {
    const source = new ReplaySource(recorded('fleet.json')); source.seek(100);
    const fold = vi.spyOn(source as unknown as { fold(position: ReplayPosition): ReplayPosition }, 'fold');
    source.seek(99); expect(fold).toHaveBeenCalledTimes(24); fold.mockClear();
    source.seek(75); expect(fold).not.toHaveBeenCalled();
    const expected = source.snapshot(); source.projection().machines.clear(); source.seek(75);
    expect(source.snapshot()).toEqual(expected);
    source.reset(); fold.mockClear(); source.seek(25); expect(fold).toHaveBeenCalledTimes(25);
    source.close();
  });

  it('maps an event sequence to the cursor where it was accepted and ignores sequences the run does not have', () => {
    const source = new ReplaySource(recorded('fleet.json'));
    // Nothing is folded yet: the mapping folds ahead and records where each sequence was accepted.
    source.seekToSequence(115);
    expect([source.cursor(), source.projection().lastSequence, source.playback()]).toEqual([115, 115, 'paused']);
    source.seekToSequence(146);
    expect([source.cursor(), source.playback()]).toEqual([146, 'ended']);
    for (const missing of [0, -1, 147, 2.5]) { source.seekToSequence(missing); expect(source.cursor()).toBe(146); }
    // Back to an earlier sequence after a reset, from the recorded acceptance.
    source.reset(); source.seekToSequence(40);
    expect([source.cursor(), source.projection().lastSequence]).toEqual([40, 40]);
    source.close();
  });

  it('freezes every event in the shared timeline, so no consumer can change another view', () => {
    const source = new ReplaySource(recorded('fleet.json'));
    source.seek(20);
    const event = source.projection().timeline![10];
    expect([Object.isFrozen(event), Object.isFrozen(event.payload)]).toEqual([true, true]);
    expect(() => { (event as { sequence: number }).sequence = 999; }).toThrow(TypeError);
    source.seek(30);
    expect(source.projection().timeline![10].sequence).toBe(11);
    source.close();
  });

  it('shares one append-only timeline: checkpoints hold no events and every projection sees exactly its prefix', () => {
    const source = new ReplaySource(recorded('fleet.json'));
    source.seek(100);
    const checkpoints = (source as unknown as { checkpoints: Map<number, { length: number; state: object }> }).checkpoints;
    expect([...checkpoints.values()].every(c => !('timeline' in c.state))).toBe(true);
    expect(checkpoints.get(75)?.length).toBe(75);
    const at100 = source.projection().timeline!;
    source.seek(40);
    expect(source.projection().timeline!.map(e => e.sequence)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    // A later move never changes a projection already handed out.
    source.seek(120);
    expect(at100).toHaveLength(100);
    expect(source.projection().timeline).toHaveLength(120);
    source.close();
  });

  it.each(['seek', 'pause', 'reset'] as const)('rejects a stale scheduled tick after %s even when cancel does nothing', action => {
    const clock = new FakeClock(); clock.cancel = () => undefined;
    const source = new ReplaySource(timingScenario(), clock); source.play(); clock.advance(0);
    expect(source.cursor()).toBe(3);
    const stale = clock.jobs.get(clock.id)!.callback;
    if (action === 'seek') source.seek(7);
    else if (action === 'pause') source.pause();
    else source.reset();
    const cursor = source.cursor(); source.play();
    const current = clock.jobs.get(clock.id)!;
    expect(current.at - clock.now()).toBe(action === 'reset' ? 0 : 1000);
    stale(); expect(source.cursor()).toBe(cursor); expect(source.playback()).toBe('playing');
    current.callback(); expect(source.cursor()).toBe(cursor + 1); source.close();
  });

  it.each(['fleet.json', 'recovery.json', 'scenario.json'])('seek(n) equals stepping n times, for every n in %s', file => {
    // The comparator inspects Map entries, so a wrong lease or status inside a Map fails the deep equality.
    expect(new Map([['a', { status: 'busy' }]])).not.toEqual(new Map([['a', { status: 'idle' }]]));
    const stepped = new ReplaySource(recorded(file));
    const expected = [{ state: stepped.projection(), snapshot: stepped.snapshot(), playback: stepped.playback() }];
    while (stepped.playback() !== 'ended') {
      stepped.step();
      expected.push({ state: stepped.projection(), snapshot: stepped.snapshot(), playback: stepped.playback() });
    }
    expect(expected).toHaveLength(stepped.total + 1);
    const sought = new ReplaySource(recorded(file));
    // Descending order proves each seek starts from a valid earlier checkpoint, not the last cursor.
    for (let n = stepped.total; n >= 0; n--) {
      sought.seek(n);
      expect(sought.cursor()).toBe(n);
      expect(sought.playback()).toBe(expected[n].playback);
      expect(sought.projection()).toEqual(expected[n].state);
      expect(sought.snapshot()).toEqual(expected[n].snapshot);
    }
    sought.seek(40);
    stepped.reset();
    for (let n = 0; n < 41; n++) stepped.step();
    sought.step();
    expect(sought.projection()).toEqual(stepped.projection());
  });

  it('pauses playback, notifies observers with reset(snapshot) and resumes from the new cursor', () => {
    const clock = new FakeClock();
    const source = new ReplaySource(timingScenario(), clock);
    const received: number[] = [];
    const resets: TransportSnapshot[] = [];
    source.subscribe(0, { next: event => received.push(event.sequence), reset: snapshot => resets.push(snapshot) });
    source.play(); clock.advance(0);
    expect(received).toEqual([1, 2, 3]);
    source.seek(5);
    expect(source.playback()).toBe('paused');
    expect(clock.jobs.size).toBe(0);
    expect(resets.map(r => r.watermark)).toEqual([5]);
    expect(resets[0].state).toEqual(source.snapshot().state);
    source.step();
    expect(received.at(-1)).toBe(6);
    source.seek(source.total);
    expect(source.playback()).toBe('ended');
    source.play(); clock.advance(10000);
    expect(clock.jobs.size).toBe(0);
    expect(source.cursor()).toBe(source.total);
  });

  it('rejects non-integer and out-of-range cursors without changing state, and ignores a closed replay', () => {
    const source = new ReplaySource(scenario());
    source.seek(3);
    const before = source.snapshot();
    for (const cursor of [-1, source.total + 1, 1.5, NaN, Infinity]) expect(() => source.seek(cursor)).toThrow(RangeError);
    expect(source.snapshot()).toEqual(before);
    source.close();
    source.seek(0);
    expect(source.cursor()).toBe(3);
  });
});

@Component({ imports: [ServiceDock], template: '<app-service-dock />' })
class DockHarness { readonly dock = viewChild.required(ServiceDock); }

describe('dock replay controls and route strip', () => {
  beforeEach(() => localStorage.removeItem(DOCK_CHOICE));
  afterEach(() => localStorage.removeItem(DOCK_CHOICE));
  async function bar(file = 'scenario.json') {
    const clock = new FakeClock();
    const data = parseScenario(JSON.parse(readFileSync(`public/demo/${file}`, 'utf8')));
    const source = new ReplaySource(data, clock);
    await TestBed.configureTestingModule({ imports: [ServiceDock], providers: [
      { provide: PlatformLocation, useClass: MockPlatformLocation },
      { provide: DeckState, useValue: { replay: () => source, live: () => null,
        incidents: () => selectIncidents(data.events), error: () => false, scenario: { name: file } } },
    ] }).compileComponents();
    const fixture = TestBed.createComponent(DockHarness);
    fixture.detectChanges();
    const dock = fixture.componentInstance.dock();
    if (!dock.expanded()) dock.toggle();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!;
    const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
    const click = (selector: string): void => { q(selector).click(); fixture.detectChanges(); };
    const press = (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event); fixture.detectChanges();
      return event;
    };
    const said = () => q('[data-announcer]').textContent!.trim();
    return { fixture, clock, source, q, all, click, press, said };
  }

  it('freezes slider value text during ticks but refreshes on pause, seek, step and end', async () => {
    const { fixture, source, clock, q } = await bar();
    const slider = q('[role=slider]'), text = () => slider.getAttribute('aria-valuetext');
    const initial = text(); source.play(); clock.advance(0); fixture.detectChanges();
    expect(source.cursor()).toBeGreaterThan(0); expect(text()).toBe(initial);
    expect(slider.getAttribute('aria-valuenow')).toBe(String(source.cursor()));
    clock.advance(1000); fixture.detectChanges(); expect(text()).toBe(initial);
    source.pause(); fixture.detectChanges(); expect(text()).toContain(`Event ${source.cursor()} of`);
    source.seek(25); fixture.detectChanges(); expect(text()).toContain('Event 25 of');
    source.step(); fixture.detectChanges(); expect(text()).toContain('Event 26 of');
    source.seek(source.total - 1); source.play(); clock.advance(100000); fixture.detectChanges();
    expect(text()).toContain(`Event ${source.total} of`); fixture.destroy();
  });

  it('plays and pauses from one toggle, steps both ways, resets, sets speed and replays from the start once ended', async () => {
    const { fixture, source, q, click, press } = await bar();
    const toggle = q<HTMLButtonElement>('[data-action=toggle]');
    expect(toggle.textContent!.trim()).toBe('Play');
    click('[data-action=toggle]');
    expect(source.playback()).toBe('playing');
    expect(toggle.textContent!.trim()).toBe('Pause');
    expect(toggle.querySelector('app-icon')?.getAttribute('data-icon')).toBe('pause');
    click('[data-action=toggle]');
    expect(source.playback()).toBe('paused');
    expect(q<HTMLButtonElement>('[data-action=back]').disabled).toBe(true);
    click('[data-action=step]'); click('[data-action=step]');
    expect(source.cursor()).toBe(2);
    expect(q('[data-position]').textContent).toContain('#2 / 105');
    const seek = vi.spyOn(source, 'seek');
    click('[data-action=back]');
    expect(seek).toHaveBeenCalledWith(1);
    expect(source.cursor()).toBe(1);
    for (const speed of [2, 5, 1]) {
      click(`[data-speed="${speed}"]`);
      expect(source.speed()).toBe(speed);
      expect(q(`[data-speed="${speed}"]`).getAttribute('aria-pressed')).toBe('true');
    }
    click('[data-action=reset]');
    expect(source.cursor()).toBe(0);
    expect(q('[data-ended]')).toBeNull();
    source.seek(source.total); fixture.detectChanges();
    expect(q('[data-ended]').textContent).toBe('Ended');
    expect([toggle.disabled, toggle.textContent!.trim(), q<HTMLButtonElement>('[data-action=step]').disabled])
      .toEqual([false, 'Replay from start', true]);
    click('[data-action=toggle]');
    expect([source.cursor(), source.playback()]).toEqual([0, 'playing']);
    source.seek(source.total); fixture.detectChanges();
    press(' ');
    expect([source.cursor(), source.playback()]).toEqual([0, 'playing']);
    fixture.destroy(); source.close();
  });

  it('announces politely on pause, seek and end, never per event while playing', async () => {
    const { fixture, clock, source, q, click, press, said } = await bar();
    expect(q('[data-announcer]').getAttribute('role')).toBe('status');
    expect(said()).toBe('');
    click('[data-action=toggle]');
    clock.advance(5000); fixture.detectChanges();
    expect(source.cursor()).toBeGreaterThan(3);
    expect(said()).toBe('');
    click('[data-action=toggle]');
    expect(said()).toMatch(new RegExp(`^Paused\\. Event ${source.cursor()} of 105, \\+00:\\d\\d\\.\\d$`));
    click('[data-action=step]');
    expect(said()).toMatch(new RegExp(`^Event ${source.cursor()} of 105, `));
    const before = said();
    press('ArrowRight', q('[role=slider]'));
    expect(said()).toBe(before);
    // Incident stops and the [ and ] jumps go through the one sequence-to-cursor mapping.
    const mapped = vi.spyOn(source, 'seekToSequence');
    click('[data-incident="57"]');
    expect(source.cursor()).toBe(57);
    expect(mapped).toHaveBeenLastCalledWith(57);
    expect(said()).toMatch(/^Error: Machine shelf-mini offline\. Event 57 of 105, \+00:\d\d\.\d$/);
    press(']');
    expect(mapped).toHaveBeenLastCalledWith(59);
    expect(said()).toMatch(/^Warning: Approval requested for task pan-304\. Event 59 of 105, /);
    click('[data-action=toggle]');
    clock.advance(10 ** 6); fixture.detectChanges();
    expect(said()).toMatch(/^Replay ended\. Event 105 of 105, /);
    fixture.destroy(); source.close();
  });

  it('takes Space, Left, Right, [ and ] outside fields, leaves Home to the page, and lists them in the shortcuts popover', async () => {
    const { fixture, source, q, press } = await bar();
    press(' ');
    expect(source.playback()).toBe('playing');
    expect(press(' ').defaultPrevented).toBe(true);
    expect(source.playback()).toBe('paused');
    press('ArrowRight'); press('ArrowRight'); press('ArrowRight');
    expect(source.cursor()).toBe(3);
    press('ArrowLeft');
    expect(source.cursor()).toBe(2);
    const field = document.createElement('input');
    const select = document.createElement('select');
    document.body.append(field, select);
    for (const target of [field, select]) expect(press('ArrowRight', target).defaultPrevented).toBe(false);
    field.remove(); select.remove();
    press('ArrowRight', document.body, { ctrlKey: true });
    press(' ', q('[data-action=step]'));
    expect([source.cursor(), source.playback()]).toEqual([2, 'paused']);
    // Batch-settled synthetic incidents fall at #57, #59, #61, #75 and #91.
    const jumps = ([']', ']', '[', '[', '[', ']'] as const).map(key => (press(key), source.cursor()));
    expect(jumps).toEqual([57, 59, 57, 57, 57, 59]);
    expect(press('Home').defaultPrevented).toBe(false);
    expect(source.cursor()).toBe(59);
    expect(q('[data-action=shortcuts]').getAttribute('popovertarget')).toBe('replay-shortcuts');
    expect(q('#replay-shortcuts').hasAttribute('popover')).toBe(true);
    expect([...q('#replay-shortcuts').querySelectorAll('kbd')].map(k => k.textContent))
      .toEqual(['Space', 'Left arrow', 'Right arrow', '[', ']']);
    fixture.destroy(); source.close();
  });

  it('is a slider with arrows, Page Up, Page Down, Home and End', async () => {
    const { fixture, source, q, press } = await bar();
    const slider = q('[role=slider]');
    const value = () => [slider.getAttribute('aria-valuenow'), slider.getAttribute('aria-valuetext')];
    expect([slider.getAttribute('aria-valuemin'), slider.getAttribute('aria-valuemax'), slider.tabIndex]).toEqual(['0', '105', 0]);
    expect(slider.getAttribute('aria-label')).toBe('Replay position');
    expect(value()).toEqual(['0', 'Event 0 of 105, +00:00.0']);
    const steps: [string, number][] = [['ArrowRight', 1], ['PageUp', 11], ['ArrowUp', 12], ['PageDown', 2], ['ArrowDown', 1],
      ['ArrowLeft', 0], ['ArrowLeft', 0], ['End', 105], ['ArrowRight', 105], ['Home', 0]];
    for (const [key, cursor] of steps) {
      expect(press(key, slider).defaultPrevented).toBe(true);
      expect(source.cursor()).toBe(cursor);
      expect(value()[0]).toBe(String(cursor));
    }
    press('End', slider);
    expect(source.playback()).toBe('ended');
    expect(value()[1]).toBe(`Event 105 of 105, ${replayOffset(source.projection().asOf, source.origin)}`);
    fixture.destroy(); source.close();
  });

  it('clusters stops that would sit closer than one 24 px target, by the measured strip width', () => {
    const shape = (file: string, width: number) => clusterStops(selectIncidents(parseScenario(JSON.parse(
      readFileSync(`public/demo/${file}`, 'utf8'))).events), file === 'fleet.json' ? 146 : 105, width)
      .map(stop => `${stop.sequence}x${stop.items.length}`);
    expect(shape('fleet.json', 1300)).toEqual(['64x2', '68x1', '115x1']);
    expect(shape('fleet.json', 700)).toEqual(['64x3', '115x1']);
    expect(shape('fleet.json', 0)).toEqual(shape('fleet.json', UNMEASURED_WIDTH));
    expect(shape('scenario.json', 1300)).toEqual(['57x1', '59x1', '61x1', '75x1', '91x1']);
    expect(shape('scenario.json', 300)).toEqual(['57x3', '75x1', '91x1']);
  });

  it('draws the signature route: termini, passed and hollow stops, clusters with a list, and a next-stop caption', async () => {
    const { fixture, source, q, all, click } = await bar('fleet.json');
    const caption = () => q('[data-caption]').textContent!.trim();
    expect(all('.terminus').map(t => t.textContent)).toEqual(['#1', '#146']);
    expect(all('.terminus').every(t => t.classList.contains('data'))).toBe(true);
    expect(caption()).toBe('Next stop #64 · Warning · Task pan-101 lease expired');
    expect(q('[data-caption]').getAttribute('aria-label')).toBe(caption());
    expect(q('#replay-caption').hasAttribute('popover')).toBe(true);
    const stops = all('[data-stop]') as HTMLButtonElement[];
    expect(stops.map(s => [s.dataset['stop'], s.getAttribute('aria-label'), s.dataset['tone'], s.textContent!.trim()])).toEqual([
      ['64', '3 incidents (Warning), events 64 to 68', 'warning', '3'],
      ['115', 'Error: Controller den-controller exhausted, event 115', 'error', '']]);
    // Severity is a shape as well as a colour: the status-label diamond (warning) and square (error) sit in each stop.
    expect(stops.map(s => s.querySelector('path')!.getAttribute('d'))).toEqual([STATUS_MARKS.warning, STATUS_MARKS.error]);
    expect(q('[data-caption] path').getAttribute('d')).toBe(STATUS_MARKS.warning);
    // The stops layer passes pointers to the slider; the stops and their lists take them back.
    expect([q('ol.stops'), stops[0], q('#stop-64')].map(e => getComputedStyle(e).pointerEvents)).toEqual(['none', 'auto', 'auto']);
    expect(stops[0].getAttribute('popovertarget')).toBe('stop-64');
    expect(q('#stop-64').hasAttribute('popover')).toBe(true);
    expect(all('#stop-64 [data-incident]').map(b => [b.dataset['incident'], b.textContent!.replace(/\s+/g, ' ').trim()])).toEqual([
      ['64', '#64 Warning: Task pan-101 lease expired'],
      ['66', '#66 Warning: Task pan-102 lease expired'], ['68', '#68 Warning: Task pan-103 lease expired']]);
    click('#stop-64 [data-incident="66"]');
    expect([source.cursor(), source.playback()]).toEqual([66, 'paused']);
    // Two of the group's three incidents are passed: it is partly passed, and says so.
    expect(stops.map(s => s.dataset['passed'])).toEqual(['some', 'none']);
    expect(stops[0].getAttribute('aria-label')).toBe('3 incidents (Warning), events 64 to 68, 2 of 3 passed');
    expect(caption()).toBe('Last stop #66 · Warning · Task pan-102 lease expired · 00:00.0 ago');
    stops[1].dispatchEvent(new FocusEvent('focus')); fixture.detectChanges();
    expect(caption()).toBe('#115 · Error · Controller den-controller exhausted');
    expect(q('[data-caption]').dataset['tone']).toBe('error');
    stops[0].dispatchEvent(new Event('pointerenter')); fixture.detectChanges();
    expect(caption()).toBe('#64 · Warning · Task pan-101 lease expired, and 2 more');
    stops[0].dispatchEvent(new Event('pointerleave')); fixture.detectChanges();
    source.seek(100); fixture.detectChanges();
    expect(caption()).toBe('Next stop #115 · Error · Controller den-controller exhausted');
    click('[data-stop="115"]');
    expect([source.cursor(), stops.map(s => s.dataset['passed'])]).toEqual([115, ['all', 'all']]);
    expect(caption()).toMatch(/^Last stop #115 · Error · Controller den-controller exhausted · 00:00\.0 ago$/);
    // The cursor is placed by left (nothing translates a full-width box past the line), and the stops paint after it.
    expect(parseFloat(q('.cursor').style.left)).toBeCloseTo(115 / 146 * 100, 3);
    expect(all('[style*=translate]')).toEqual([]);
    expect(q('[role=slider]').compareDocumentPosition(q('ol.stops')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fixture.destroy(); source.close();
  });

  it('turns single-key shortcuts (Space, [ and ]) off with a remembered switch; the arrows stay on', async () => {
    localStorage.removeItem('swarm-deck.single-key-shortcuts');
    const first = await bar();
    const toggle = first.q<HTMLInputElement>('#replay-shortcuts input[role=switch][data-single-keys]');
    expect([toggle.type, toggle.checked, toggle.parentElement!.textContent!.trim()]).toEqual(['checkbox', true, 'Single-key shortcuts']);
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    for (const key of [' ', ']', '[']) expect(first.press(key).defaultPrevented).toBe(false);
    expect([first.source.cursor(), first.source.playback()]).toEqual([0, 'paused']);
    first.press('ArrowRight');
    expect(first.source.cursor()).toBe(1);
    expect(localStorage.getItem('swarm-deck.single-key-shortcuts')).toBe('off');
    first.fixture.destroy(); first.source.close();
    TestBed.resetTestingModule();
    const second = await bar();
    expect(second.q<HTMLInputElement>('[data-single-keys]').checked).toBe(false);
    second.fixture.destroy(); second.source.close();
    localStorage.removeItem('swarm-deck.single-key-shortcuts');
    TestBed.resetTestingModule();
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const third = await bar();
    expect(third.q<HTMLInputElement>('[data-single-keys]').checked).toBe(true);
    blocked.mockRestore();
    // Coarse pointers hide the Keys button, so character keys then act only with focus inside the bar.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    third.press(']');
    expect(third.source.cursor()).toBe(0);
    third.press(']', third.q('[data-action=step]'));
    expect(third.source.cursor()).toBe(57);
    vi.unstubAllGlobals();
    third.fixture.destroy(); third.source.close();
  });
});
