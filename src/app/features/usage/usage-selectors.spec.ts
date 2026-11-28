import { readFileSync } from 'node:fs';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { selectUsage, seriesGeometry, seriesSummary } from './usage-selectors';

const replay = () => new ReplaySource(parseScenario(JSON.parse(readFileSync('public/demo/fleet.json', 'utf8'))));
function recorded() { const source = replay(); source.seek(source.total); return source; }
function view(source: ReplaySource) {
  return selectUsage(source.projection(), { now: Date.parse(source.projection().asOf!), ...DEFAULT_FRESHNESS }, source.origin);
}
describe('Usage selectors', () => {
  it('preserves recorded fleet points and current readings on one shared scale', () => {
    const source = recorded(), result = view(source);
    expect(result.controllers.map(c => c.points.length)).toEqual([9, 12]);
    expect(result.controllers[0].points[0]).toMatchObject({ sequence: 10, value: 0 });
    expect(result.controllers[0].points.at(-1)).toMatchObject({ sequence: 131, value: 0.055 });
    expect(result.controllers[1].points.at(-1)).toMatchObject({ sequence: 138, value: 0.058 });
    expect(result.controllers[0].geometry.path).toContain(' H');
    expect(result.fleet.missingAgents).toBe(0); expect(result.fleet.staleAgents).toBe(0);
    expect(result.exhausted).toBe(1); source.close();
  });
  it('marks the recorded worker exhaustion at #115 independently of low reported usage', () => {
    const source = replay(); source.seek(114);
    expect(view(source).controllers[0].onsets).toEqual([]);
    source.seek(115); const controller = view(source).controllers[0];
    expect(controller.onsets.map(o => o.sequence)).toEqual([115]);
    expect(controller.usage.windowPercent).toBe(0.055);
    expect(controller.effective.conflict).toContain('Worker reports exhausted');
    expect(controller.summary).toContain('exhaustion onset #115'); source.close();
  });
  it('splits a recorded series at a null report without turning it into zero', () => {
    const source = recorded(), state = structuredClone(source.projection());
    const report = state.timeline!.find(e => e.sequence === 30)!;
    if (report.eventType !== 'UsageReported') throw new Error('Recorded usage milestone changed');
    report.payload.windowPercent = null;
    const controller = selectUsage(state, { now: Date.parse(state.asOf!), ...DEFAULT_FRESHNESS }, source.origin).controllers[0];
    expect(controller.geometry.points.find(p => p.sequence === 30)?.y).toBeNull();
    expect(controller.geometry.path.match(/M/g)).toHaveLength(2);
    const onlyUnknown = [{ sequence: 1, timestamp: source.origin, value: null }];
    expect(seriesGeometry(onlyUnknown, source.origin, state.asOf).path).toBe('');
    expect(seriesSummary(onlyUnknown, [])).toContain('Minimum unknown; maximum unknown; current unknown'); source.close();
  });
  it('keeps missing/stale usage honest, resource gaps null and source input unchanged', () => {
    const source = recorded(), state = source.projection(), before = structuredClone(state);
    const stale = selectUsage(state, { now: Date.parse(state.asOf!) + 60001, ...DEFAULT_FRESHNESS }, source.origin);
    expect(stale.fleet.staleAgents).toBe(2);
    selectUsage(state, { now: Date.parse(state.asOf!), ...DEFAULT_FRESHNESS }, source.origin);
    expect(state).toEqual(before);
    const missing = selectUsage({ ...state, usage: new Map(), timeline: [] }, { now: 0, ...DEFAULT_FRESHNESS }, source.origin);
    expect(missing.fleet.missingAgents).toBe(2); expect(missing.fleet.inputTokens).toBeNull();
    expect(missing.controllers.every(c => c.geometry.path === '')).toBe(true); source.close();
  });
});
