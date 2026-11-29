import { TestBed } from '@angular/core/testing';
import { DeckState } from '../../app.state';
import { Events, EventsPage } from './events';
import { sample } from './events-fixtures';

function render(events = [sample(1)], cursor = 1) {
  const fixture = TestBed.createComponent(Events);
  fixture.componentRef.setInput('events', events); fixture.componentRef.setInput('cursor', cursor);
  fixture.componentRef.setInput('origin', '2026-01-01T00:00:00Z'); fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
}
describe('Events surface', () => {
  it('connects Replay to here to the shared DeckState source', () => {
    const seek = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: DeckState, useValue: {
      source: () => ({ projection: () => ({ timeline: [sample(1)] }), origin: '2026-01-01T00:00:00Z', seekToSequence: seek }),
      seek, views: () => ({ controller: { sequence: 1 } }),
    } }] });
    const fixture = TestBed.createComponent(EventsPage); fixture.detectChanges();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')];
    buttons.find(button => button.getAttribute('aria-label') === 'Replay to event 1')!.click();
    expect(seek).toHaveBeenCalledWith(1);
  });
  it('migrates machine/controller filtering and holds scroll when follow is off, then resumes following', () => {
    const { fixture, component, element } = render([sample(1), sample(2, { machineId: 'beta', agentId: 'b' }), sample(3, { agentId: 'b' })]);
    const timeline = element.querySelector<HTMLElement>('.timeline')!;
    Object.defineProperty(timeline, 'scrollHeight', { configurable: true, value: 500 });
    component.machine.set('alpha'); component.agent.set('a'); fixture.detectChanges();
    expect(element.querySelectorAll('tbody tr[data-sequence]')).toHaveLength(1);
    expect(timeline.textContent).toContain('progress 1');
    component.follow.set(false); fixture.detectChanges(); timeline.scrollTop = 12;
    component.agent.set(''); fixture.detectChanges();
    expect(element.querySelectorAll('tbody tr[data-sequence]')).toHaveLength(2);
    expect(timeline.scrollTop).toBe(12);
    component.follow.set(true); fixture.detectChanges(); expect(timeline.scrollTop).toBe(500);
    component.machine.set('absent'); fixture.detectChanges();
    expect(timeline.textContent).toContain('No events match: machine absent');
    component.clear(); fixture.detectChanges(); expect(component.filtered()).toHaveLength(3);
  });
  it('narrows controller choices when a machine changes and clears the previous controller', () => {
    const { fixture, component, element } = render([sample(1), sample(2, { machineId: 'beta', agentId: 'b' })]);
    component.agent.set('b');
    const select = element.querySelectorAll('select')[1]; select.value = 'alpha'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(component.agent()).toBe(''); expect(component.agentIds()).toEqual(['a']);
  });
  it('hides telemetry by default with a hidden count, then reveals it through the toggle', () => {
    const { fixture, element } = render([sample(1), sample(2, { eventType: 'HeartbeatReceived', payload: { simulated: true } }),
      sample(3, { eventType: 'UsageReported', payload: { intervalStart: '2026-01-01T00:00:00Z', intervalEnd: '2026-01-01T00:00:03Z', source: 'simulated' } })]);
    expect(element.textContent).toContain('Show heartbeats and usage (2 hidden)');
    expect(element.querySelectorAll('[data-sequence]')).toHaveLength(1);
    const toggle = element.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1]; toggle.click(); fixture.detectChanges();
    expect(element.querySelectorAll('[data-sequence]')).toHaveLength(3);
  });
  it('marks the cursor, shows replay time/severity, links entities, seeks and expands/copies JSON', async () => {
    const { fixture, component, element } = render([sample(1, { eventType: 'TaskFailed', payload: { reason: 'Synthetic failure', retryable: false }, correlationId: 'correlation' })]);
    const row = element.querySelector('[data-sequence="1"]')!;
    expect(row.getAttribute('aria-current')).toBe('step'); expect(row.getAttribute('data-severity')).toBe('Error');
    expect(row.textContent).toContain('Error'); expect(row.querySelector('time')?.textContent).toBe('+00:01.0');
    expect([...row.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['#/fleet?node=alpha', '#/fleet?node=alpha%2Fa', '#/tasks?task=delivery']);
    const seek = vi.fn(); component.replayed.subscribe(seek);
    row.querySelector<HTMLButtonElement>('button')!.click(); expect(seek).toHaveBeenCalledWith(1);
    expect(row.querySelector('button')?.getAttribute('aria-label')).toBe('Replay to event 1');
    expect(element.querySelectorAll('thead th')).toHaveLength(7);
    const filters = element.querySelector<HTMLButtonElement>('.filters-toggle')!;
    expect(filters.getAttribute('aria-expanded')).toBe('false'); filters.click(); fixture.detectChanges();
    expect(filters.getAttribute('aria-expanded')).toBe('true');
    row.querySelector<HTMLButtonElement>('[aria-expanded]')!.click(); fixture.detectChanges();
    expect(element.querySelector('dl')?.textContent).toContain('correlation'); expect(element.querySelector('dl')?.textContent).toContain('Synthetic failure');
    const writeText = vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    element.querySelector<HTMLButtonElement>('.detail button')!.click(); await fixture.whenStable();
    expect(JSON.parse(writeText.mock.calls[0][0]).sequence).toBe(1); expect(element.textContent).toContain('Copied event #1');
  });
  it('renders at most 100 of 5,000 rows with window navigation and shows event-zero guidance', () => {
    const empty = render([]); expect(empty.element.textContent).toContain('No events replayed yet.'); empty.fixture.destroy();
    const { fixture, component, element } = render(Array.from({ length: 5000 }, (_, index) => sample(index + 1)), 5000);
    fixture.detectChanges();
    expect(element.querySelectorAll('[data-sequence]')).toHaveLength(100);
    expect(element.querySelector('[aria-current=step]')?.textContent).toContain('#5000');
    element.querySelector<HTMLButtonElement>('nav button')!.click(); fixture.detectChanges();
    expect(component.follow()).toBe(false); expect(element.querySelectorAll('[data-sequence]')).toHaveLength(100);
    expect(element.textContent).toContain('Window 49 of 50');
  });
  it('omits routine tier labels and keeps commander context as plain text', () => {
    const { element } = render([sample(1, { machineId: 'commander', agentId: 'commander' })]);
    expect(element.querySelector('.severity')).toBeNull();
    expect(element.querySelector('.machine-cell a, .controller-cell a')).toBeNull();
    expect(element.querySelector('.machine-cell')?.textContent).toContain('commander');
  });
});
