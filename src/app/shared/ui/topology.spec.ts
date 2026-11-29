import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { emptyProjection, Machine } from '../../core/projections/state';
import { EventMotion } from './event-motion';
import { Topology, topologyNodes } from './topology';
import { DEFAULT_FRESHNESS } from './view-config';
import { selectViews } from './view-selectors';

const origin = Date.parse('2026-01-01T00:00:00Z');
const stamp = (seconds: number) => new Date(origin + seconds * 1000).toISOString();
function fleet() {
  const state = emptyProjection();
  for (const id of ['z', 'a']) state.machines.set(id, { id, name: id, status: 'online', capabilities: [], lastHeartbeat: stamp(0) });
  state.agents.set('a/controller', { id: 'controller', machineId: 'a', role: 'controller', status: 'idle', capabilities: [] });
  state.agents.set('a/worker', { id: 'worker', machineId: 'a', role: 'worker', status: 'idle', capabilities: [] });
  return state;
}
async function render(reduced = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }));
  const motion = new EventMotion(), now = signal(origin + 1000), state = fleet();
  TestBed.configureTestingModule({ providers: [{ provide: DeckState, useValue: { motion, now, freshness: () => DEFAULT_FRESHNESS } }] });
  const fixture = TestBed.createComponent(Topology);
  function refresh() {
    fixture.componentRef.setInput('state', { ...state });
    fixture.componentRef.setInput('machines', selectViews(state, DEFAULT_FRESHNESS, now()).machines);
  }
  refresh(); await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  async function beat(seconds: number) {
    now.set(origin + seconds * 1000);
    state.machines.set('a', { ...state.machines.get('a')!, lastHeartbeat: stamp(seconds) });
    motion.next({ schemaVersion: 1, streamId: 'stream', eventId: 'beat-' + seconds, sequence: seconds,
      eventType: 'HeartbeatReceived', machineId: 'a', timestamp: stamp(seconds), payload: { simulated: false } } satisfies RelayEvent);
    refresh(); await fixture.whenStable();
  }
  async function start() {
    const target = host.querySelector('.heartbeat-report');
    if (target) {
      const event = new Event('animationstart', { bubbles: true });
      Object.defineProperty(event, 'animationName', { value: 'heartbeat-report' });
      target.dispatchEvent(event); await fixture.whenStable();
    }
  }
  return { fixture, host, state, now, motion, refresh, beat, start };
}

describe('Overview topology', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); });
  it('sorts machine ids on a deterministic evenly spaced ring, with controllers only as satellites', () => {
    const state = fleet(), nodes = topologyNodes(state, selectViews(state, DEFAULT_FRESHNESS, origin + 1000).machines);
    expect(nodes.map(node => node.id)).toEqual(['a', 'z']);
    expect(nodes[0].x).toBeCloseTo(300); expect(nodes[0].y).toBeCloseTo(60);
    expect(nodes[1].y).toBeCloseTo(360);
    expect(nodes[0].controllers.map(agent => agent.id)).toEqual(['controller']);
    state.machines = new Map([...state.machines].reverse());
    expect(topologyNodes(state, selectViews(state).machines).map(node => [node.id, node.x, node.y]))
      .toEqual(nodes.map(node => [node.id, node.x, node.y]));
  });
  it('renders one machine node per machine, shared bullets, and keyboard Fleet links for machines and satellites', async () => {
    const { host } = await render();
    expect(host.querySelectorAll('[data-machine]')).toHaveLength(2);
    expect(host.querySelectorAll('app-machine-bullet')).toHaveLength(2);
    expect(host.querySelectorAll('.satellite')).toHaveLength(1);
    for (const link of host.querySelectorAll('svg a')) {
      expect(link.getAttribute('tabindex')).toBe('0');
      expect(link.getAttribute('href')).toMatch(/^#\/fleet\?node=[az]$/);
      expect(link.getAttribute('aria-label')).toContain('Open Fleet');
    }
    expect(host.textContent).toContain('In service');
  });
  it('uses solid service, dashed stale/unknown and broken explicitly offline edges with state text', async () => {
    const { host, state, now, refresh, fixture } = await render();
    expect(host.querySelectorAll('[data-edge="service"]')).toHaveLength(2);
    now.set(origin + 31000); refresh(); await fixture.whenStable();
    expect(host.querySelectorAll('[data-edge="stale"]')).toHaveLength(2);
    expect(host.textContent).toContain('Stale (Offline)');
    state.machines.set('a', { ...state.machines.get('a')!, status: 'offline' });
    state.machines.set('z', { ...state.machines.get('z')!, status: 'unknown' });
    refresh(); await fixture.whenStable();
    expect(host.querySelectorAll('[data-edge="offline"] line')).toHaveLength(2);
    expect(host.querySelector('[data-edge="unknown"]')).not.toBeNull();
    expect(host.textContent).toContain('Unknown');
  });
  it('pulses once for a changed delivered heartbeat, never initial load, unrelated refresh, seek or stale/offline edges', async () => {
    const r = await render();
    expect(r.host.querySelector('.edge-report')).toBeNull();
    await r.beat(2); await r.start();
    expect(r.host.querySelectorAll('.edge-report')).toHaveLength(1);
    r.host.querySelector('.edge-report')!.dispatchEvent(new Event('animationend'));
    await r.fixture.whenStable(); r.refresh(); await r.fixture.whenStable();
    expect(r.host.querySelector('.edge-report')).toBeNull();
    await r.beat(3); await r.start(); r.motion.reset(); await r.fixture.whenStable();
    expect(r.host.querySelector('.edge-report')).toBeNull();
    await r.beat(4); await r.start(); r.now.set(origin + 40000); r.refresh(); await r.fixture.whenStable();
    expect(r.host.querySelector('.edge-report')).toBeNull();
    r.state.machines.set('a', { ...r.state.machines.get('a')!, status: 'offline' });
    await r.beat(41); await r.start(); expect(r.host.querySelector('.edge-report')).toBeNull();
  });
  it('suppresses heartbeat and edge motion with reduced motion', async () => {
    const r = await render(true); await r.beat(2); await r.start();
    expect(r.host.querySelector('.heartbeat-report')).toBeNull();
    expect(r.host.querySelector('.edge-report')).toBeNull();
    expect(readFileSync('src/app/shared/ui/topology.css', 'utf8')).toContain('prefers-reduced-motion: reduce');
  });
  it('adds nothing for an empty fleet and encodes opaque machine ids', async () => {
    const r = await render(); r.state.machines.clear(); r.refresh(); await r.fixture.whenStable();
    expect(r.host.querySelector('section')).toBeNull();
    const machine: Machine = { id: 'a / b', status: 'unknown', capabilities: [] };
    r.state.machines.set(machine.id, machine);
    expect(topologyNodes(r.state, selectViews(r.state).machines)[0].href).toBe('#/fleet?node=a%20%2F%20b');
  });
  it('bounds the ring and satellites within a scalable viewBox at phone, tablet and desktop widths', () => {
    const state = fleet();
    for (let i = 0; i < 12; i++) state.machines.set(String(i), { id: String(i), status: 'unknown', capabilities: [] });
    for (const width of [390, 768, 1440]) for (const node of topologyNodes(state, selectViews(state).machines)) {
      const scale = Math.min(width - 48, 600) / 600;
      expect((node.x - 62) * scale).toBeGreaterThanOrEqual(0);
      expect((node.x + 62) * scale).toBeLessThanOrEqual(width - 48);
    }
  });
});
