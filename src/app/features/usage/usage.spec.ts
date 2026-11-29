import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { DeckState } from '../../app.state';
import { emptyProjection } from '../../core/projections/state';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { Usage, UsagePage } from './usage';

function recorded() { const source = new ReplaySource(parseScenario(JSON.parse(readFileSync('public/demo/fleet.json', 'utf8')))); source.seek(source.total); return source; }
describe('Usage surface', () => {
  it('renders shared SVG scales, direct current labels, summaries, fleet counts and usage footers', () => {
    const source = recorded(), fixture = TestBed.createComponent(Usage);
    fixture.componentRef.setInput('projection', source.projection()); fixture.componentRef.setInput('origin', source.origin); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.multiple')).toHaveLength(2);
    expect(element.querySelector('.fleet')?.textContent).toContain('1 exhausted · 0 missing · 0 stale');
    expect(element.querySelector('svg')?.textContent).toContain('80 high'); expect(element.querySelector('svg')?.textContent).toContain('100 exhausted');
    expect(element.querySelector('svg .current')?.textContent).toBe('0.06 %');
    expect(element.querySelector('.current-value')?.textContent).toBe('0.06 % of window');
    expect(element.querySelector('svg .current')?.getAttribute('text-anchor')).toBe('end');
    expect(element.querySelector('.multiple .visually-hidden')?.textContent).toContain('Minimum 0%; maximum 0.288%; current 0.055%; exhaustion onset #115');
    expect(element.querySelector('footer')?.textContent).toContain('Tokens in'); expect(element.querySelector('footer')?.textContent).toContain('Source');
    expect(element.querySelector('footer')?.textContent).toContain('As of'); expect(element.querySelector('footer')?.textContent).toContain('Resets'); source.close();
  });
  it('makes each chart one tab stop whose arrow keys rove between points with a visible mark, and seeks on Enter, Space and click', () => {
    const source = recorded(), seek = vi.spyOn(source, 'seek');
    TestBed.configureTestingModule({ providers: [{ provide: DeckState, useValue: { source: () => source, now: () => Date.parse(source.projection().asOf!), seek: (n: number) => source.seekToSequence(n) } }] });
    const fixture = TestBed.createComponent(UsagePage); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const chart = element.querySelector<SVGSVGElement>('.multiple svg')!, points = [...chart.querySelectorAll<SVGGElement>('[role=button]')];
    const status = () => element.querySelector('[role=status]')?.textContent;
    expect(points[0].getAttribute('aria-label')).toContain('0 % · #10 · +');
    // One tab stop per chart, none per point.
    expect(chart.getAttribute('tabindex')).toBe('0');
    expect(points.some(point => point.hasAttribute('tabindex'))).toBe(false);
    expect(chart.querySelector('[data-focus-mark]')).toBeNull();
    chart.dispatchEvent(new FocusEvent('focus')); fixture.detectChanges();
    // Focus starts on the latest report and draws a focus mark in the plot.
    expect(chart.getAttribute('aria-activedescendant')).toBe(points.at(-1)!.id);
    expect(points.at(-1)!.querySelector('[data-focus-mark]')).not.toBeNull();
    const key = (name: string) => { chart.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); fixture.detectChanges(); };
    key('Home');
    expect(chart.getAttribute('aria-activedescendant')).toBe(points[0].id);
    expect(status()).toContain('#10');
    key('ArrowRight');
    expect(chart.getAttribute('aria-activedescendant')).toBe(points[1].id);
    key('ArrowLeft'); key('ArrowLeft');
    expect(chart.getAttribute('aria-activedescendant')).toBe(points[0].id);
    for (const name of ['Enter', ' ']) { key(name); expect(seek).toHaveBeenLastCalledWith(10); }
    chart.dispatchEvent(new FocusEvent('blur')); fixture.detectChanges();
    expect(chart.querySelector('[data-focus-mark]')).toBeNull();
    points[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(seek).toHaveBeenLastCalledWith(10); source.close();
  });
  it('shows unknown machine resources and SIM without substituting zero, and draws resource histories', () => {
    const source = recorded(), state = structuredClone(source.projection());
    state.machines.values().next().value!.resources = { cpuPercent: null, ramPercent: 42, simulated: true, asOf: state.asOf! };
    const fixture = TestBed.createComponent(Usage); fixture.componentRef.setInput('projection', state); fixture.componentRef.setInput('origin', source.origin); fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')!;
    expect(row.textContent).toContain('SIM'); expect(row.querySelector('td')?.textContent).toContain('unknown'); expect(row.textContent).toContain('42 %');
    expect(row.querySelectorAll('.spark path')).toHaveLength(2);
    // Resource histories never borrow the usage exhaustion copy.
    expect(row.textContent).not.toContain('exhaustion onset'); source.close();
  });
  it('teaches event zero and leaves each controller with no reports as an empty plot', () => {
    const fixture = TestBed.createComponent(Usage); fixture.componentRef.setInput('projection', emptyProjection()); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement; expect(element.textContent).toContain('No usage reported yet. Controllers report usage with their heartbeats.');
    // No agents yet: no fleet sentence about unknown tokens across zero agents.
    expect(element.querySelector('.fleet')).toBeNull();
    const source = recorded(); fixture.componentRef.setInput('projection', { ...source.projection(), usage: new Map(), timeline: [] }); fixture.detectChanges();
    expect(element.querySelectorAll('.multiple')).toHaveLength(2); expect(element.textContent).toContain('unknown · No reports for this controller.');
    expect([...element.querySelectorAll('.multiple .series')].every(path => path.getAttribute('d') === '')).toBe(true); source.close();
  });
});
