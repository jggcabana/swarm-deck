import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { emptyProjection } from '../../core/projections/state';
import { selectViews } from '../../shared/ui/view-selectors';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { Fleet } from './fleet';
import { FleetStage, stageNode } from './fleet-stage';

/** Stands in for the real element: the specs cover Deck's wiring, not SwarmViz rendering (SwarmViz tests that). */
class StubFleet extends HTMLElement {
  dataCalls: { machines: { id: string }[] }[] = [];
  pushed: { type: string }[][] = [];
  options: { motion?: string; now?: () => number; staleAfterMs?: number } = {};
  state = { agents: new Map<string, unknown>() };
  set data(value: { machines: { id: string }[] }) { this.dataCalls.push(value); }
  push(...events: { type: string }[]): void { this.pushed.push(events); }
  refreshTheme(): void { /* no theme to redraw */ }
}
if (!customElements.get('svz-fleet')) customElements.define('svz-fleet', StubFleet);

const scenario = () => parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')));
const stub = (root: HTMLElement) => root.querySelector('svz-fleet') as unknown as StubFleet;

function stage(source = new ReplaySource(scenario())) {
  const fixture = TestBed.createComponent(FleetStage);
  fixture.componentRef.setInput('source', source);
  fixture.detectChanges();
  return { fixture, source, element: fixture.nativeElement as HTMLElement };
}

describe('Fleet stage', () => {
  it('feeds Relay envelopes to push() through the adapter, after one motionless setData', () => {
    const { element, source } = stage();
    const fleet = stub(element);
    expect(fleet.dataCalls).toHaveLength(1);
    expect(fleet.dataCalls[0].machines).toEqual([]);
    expect(fleet.pushed).toHaveLength(0);
    source.step();
    source.step();
    const events = fleet.pushed.flat();
    expect(events.length).toBeGreaterThan(0);
    // Fleet events, not Relay envelopes: the adapter translated them.
    expect(events.every(event => 'type' in event && !('eventType' in event))).toBe(true);
    expect(fleet.dataCalls).toHaveLength(1);
  });

  it('calls setData, never push, when the stream is replaced (seek or reset)', () => {
    const { element, source } = stage();
    const fleet = stub(element);
    source.seek(12);
    expect(fleet.dataCalls).toHaveLength(2);
    expect(fleet.dataCalls[1].machines.length).toBeGreaterThan(0);
    expect(fleet.pushed).toHaveLength(0);
    source.reset();
    expect(fleet.dataCalls).toHaveLength(3);
    expect(fleet.dataCalls[2].machines).toEqual([]);
    expect(fleet.pushed).toHaveLength(0);
    source.step();
    expect(fleet.pushed.length).toBeGreaterThan(0);
  });

  it('passes the replay clock as options.now and follows motion preferences with motion: auto', () => {
    const { element, source } = stage();
    const options = stub(element).options;
    expect(options.motion).toBe('auto');
    const origin = Date.parse(source.origin);
    expect(options.now!()).toBe(origin);
    source.seek(12);
    expect(options.now!()).toBe(Date.parse(source.projection().asOf!));
    expect(options.now!()).toBeGreaterThan(origin);
    expect(options.now!()).not.toBe(Date.now());
  });

  it('labels the stage as a recorded run, in replay', () => {
    expect(stage().element.querySelector('.source')?.textContent).toBe('Recorded Relay run');
  });

  it('disposes the stage on route leave (component destroy removes the element and its subscription)', () => {
    const { fixture, element, source } = stage();
    const fleet = stub(element);
    expect(fleet.isConnected).toBe(true);
    fixture.destroy();
    expect(fleet.isConnected).toBe(false);
    expect(document.querySelector('svz-fleet')).toBeNull();
    source.step();
    expect(fleet.pushed).toHaveLength(0);
  });
});

describe('Stage selection', () => {
  it('maps a machine, a controller and a sub-agent to the table node they belong to', () => {
    const agents = new Map<string, never>([
      ['c', { id: 'c', machineId: 'm', depth: 0 } as never],
      ['sub', { id: 'sub', machineId: 'm', parentId: 'c', depth: 1 } as never],
    ]);
    expect(stageNode({ kind: 'machine', id: 'm' }, agents)).toBe('m');
    expect(stageNode({ kind: 'agent', id: 'c' }, agents)).toBe('m/c');
    expect(stageNode({ kind: 'agent', id: 'sub' }, agents)).toBe('m/c');
    expect(stageNode({ kind: 'agent', id: 'unknown' }, agents)).toBeNull();
    expect(stageNode({ kind: 'message', id: 'x' }, agents)).toBeNull();
    expect(stageNode(null, agents)).toBeNull();
  });

  it('selects the matching table row when svz-select fires on the stage', () => {
    const fixture = TestBed.createComponent(Fleet);
    const views = selectViews(emptyProjection());
    fixture.componentRef.setInput('machines', views.machines);
    fixture.componentRef.setInput('controller', views.controller);
    fixture.componentRef.setInput('source', new ReplaySource(scenario()));
    const picked: (string | null)[] = [];
    fixture.componentInstance.picked.subscribe(node => picked.push(node));
    fixture.detectChanges();
    const fleet = stub(fixture.nativeElement);
    fleet.state.agents.set('c', { id: 'c', machineId: 'm', depth: 0 });
    fleet.dispatchEvent(new CustomEvent('svz-select', { detail: { kind: 'agent', id: 'c' }, bubbles: true }));
    expect(picked).toEqual(['m/c']);
    fleet.dispatchEvent(new CustomEvent('svz-select', { detail: null, bubbles: true }));
    expect(picked).toEqual(['m/c']);
  });

  it('renders no stage without a source', () => {
    const fixture = TestBed.createComponent(Fleet);
    const views = selectViews(emptyProjection());
    fixture.componentRef.setInput('machines', views.machines);
    fixture.componentRef.setInput('controller', views.controller);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-fleet-stage')).toBeNull();
  });
});
