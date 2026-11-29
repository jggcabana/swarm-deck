import { readFileSync } from 'node:fs';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeckState } from '../../app.state';
import { selectViews } from '../../shared/ui/view-selectors';
import { selectIncidents } from '../replay/incidents';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { Overview } from './overview';

function render(cursor = 0, file = 'fleet', wallNow?: number) {
  const scenario = parseScenario(JSON.parse(readFileSync(`public/demo/${file}.json`, 'utf8')));
  const source = new ReplaySource(scenario);
  source.seek(cursor);
  const views = computed(() => selectViews(source.projection()));
  const now = signal(wallNow ?? 0);
  const deck = { source: signal(source), replay: () => source, live: () => wallNow === undefined ? null : {},
    now: () => wallNow === undefined ? source.projection().asOf ? Date.parse(source.projection().asOf!) : 0 : now(),
    seek: (sequence: number) => source.seekToSequence(sequence), views, incidents: signal(selectIncidents(scenario.events)),
    at: computed(() => source.cursor() || null) };
  TestBed.configureTestingModule({ imports: [Overview], providers: [provideRouter([]), { provide: DeckState, useValue: deck }] });
  const fixture = TestBed.createComponent(Overview);
  const refresh = () => { fixture.componentRef.setInput('kpis', views().kpis); fixture.detectChanges(); };
  refresh();
  const host = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const text = () => host.textContent!.replace(/\s+/g, ' ').trim();
  return { source, host, q, text, refresh, fixture, now };
}

describe('Overview operator board', () => {
  it('orients event zero toward Play and teaches every empty section, with attention first', () => {
    const { host, q, text } = render();
    expect(q('[data-orientation]').textContent).toContain('Press Play');
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toEqual([
      'Needs attention', 'Line status', 'Task flow', 'Recent events',
    ]);
    expect(host.querySelectorAll('app-empty-state')).toHaveLength(4);
    expect(text()).toContain('Disruptions, failed tasks, approvals and unanswered questions will appear here');
    expect(q('[data-kpi=machines]').textContent).toBe('0 of 0 machines online');
    expect(host.querySelector('[data-health=clear]')).toBeNull();
    expect(host.querySelector('[data-run-summary]')).toBeNull();
    expect(host.querySelector('.kpis')).toBeNull();
  });

  it('says All clear as of the current sequence and keeps teaching when the queue is empty', () => {
    const events = JSON.parse(readFileSync('public/demo/fleet.json', 'utf8')).events as { eventType: string; sequence: number }[];
    const sequence = events.find(event => event.eventType === 'HeartbeatReceived')!.sequence;
    const { q, host } = render(sequence);
    expect(q('[data-health=clear]').textContent).toBe(`All clear as of #${sequence}`);
    expect(q('.attention app-empty-state').textContent).toContain('the event where they began');
    expect(host.querySelector('[data-orientation]')).toBeNull();
    expect(host.querySelector('[data-health=attention]')).toBeNull();
  });

  it('does not claim All clear before a device has registered, even after tasks arrive', () => {
    const { host } = render(1);
    expect(host.querySelector('[data-health=clear]')).toBeNull();
    expect(host.querySelector('[data-kpi=machines]')?.textContent).toBe('0 of 0 machines online');
  });

  it('ticks live attention onset ages against wall time without moving the replay-relative origin', () => {
    const events = JSON.parse(readFileSync('public/demo/fleet.json', 'utf8')).events as { sequence: number; timestamp: string }[];
    const onset = events.find(event => event.sequence === 116)!;
    const { q, now, refresh } = render(116, 'fleet', Date.parse(onset.timestamp) + 65000);
    expect(q('[data-attention=failed] .address').textContent).toContain('1 min 5 s ago');
    now.update(value => value + 1000); refresh();
    expect(q('[data-attention=failed] .address').textContent).toContain('1 min 6 s ago');
  });

  it('shows severity, sentence, entity and onset; Show seeks to the onset and a closed replay disables it', () => {
    const { source, q, host, refresh } = render(146);
    const item = q('[data-attention=exhausted]');
    expect(item.textContent).toContain('Error:');
    expect(item.textContent).toContain('Controller den-controller is exhausted.');
    expect(item.textContent).toContain('since #115');
    expect(item.querySelector('a')?.textContent).toBe('Controller den-controller');
    expect(item.querySelector('button')?.getAttribute('aria-label')).toBe('Replay to event 115');
    expect(item.querySelector('svg path')?.getAttribute('d')).toBe('M1.5 1.5h7v7h-7z');
    expect(item.querySelector('a')?.getAttribute('href')).toContain('node=den-tower%2Fden-controller');
    expect(item.querySelector('a')?.getAttribute('href')).toContain('at=146');
    expect(host.querySelector('[data-health=clear]')).toBeNull();
    expect(q('[data-health=attention]').textContent).toContain('items need attention');
    item.querySelector<HTMLButtonElement>('button')!.click(); refresh();
    expect([source.cursor(), source.playback()]).toEqual([115, 'paused']);
    source.close(); refresh();
    expect([...host.querySelectorAll<HTMLButtonElement>('.queue button')].every(b => b.disabled)).toBe(true);
  });

  it('draws each controller line with effective status, bullet, lease slots, usage and conflicting reports', () => {
    const { host, q } = render(115);
    expect(host.querySelectorAll('[data-line]')).toHaveLength(2);
    const line = q('[data-line=den-controller]');
    expect(line.querySelector('app-machine-bullet')?.getAttribute('aria-label')).toBe('den-tower');
    expect(line.querySelector('app-status-label')?.getAttribute('data-state')).toBe('exhausted');
    expect(line.querySelector('app-slot-strip ol')?.getAttribute('aria-label')).toBe('3 of 3 slots held');
    expect(line.querySelectorAll('app-slot-strip a')).toHaveLength(3);
    expect(line.querySelector('[role=meter]')?.getAttribute('aria-valuenow')).toBe('0.055');
    expect(line.textContent).toContain('Worker reports exhausted; last usage report 0.06 % (simulated)');
    expect(q('[data-kpi=machines]').textContent).toBe('2 of 2 machines online');
    expect(q('[data-kpi=busy]').textContent).toBe('0 running · 2 in service');
  });

  it('draws worker lines too and counts the summary over the lines it draws, never beside an empty panel', () => {
    const { host, q } = render(50, 'recovery');
    expect([...host.querySelectorAll('[data-line]')].map(l => l.getAttribute('data-kind'))).toEqual(['Worker', 'Worker']);
    expect(q('[data-line=attic-worker-1] a').textContent).toBe('Worker attic-worker-1');
    expect(q('[data-kpi=busy]').textContent).toBe('0 running · 2 in service');
    expect(q('[aria-labelledby=lines-heading] app-empty-state')).toBeNull();
  });

  it('shows unknown usage before any report without inventing a zero-valued meter', () => {
    const { q } = render(8);
    expect(q('.line app-meter').textContent).toContain('unknown');
    expect(q('.line app-meter').querySelector('[role=meter]')).toBeNull();
  });

  it('renders one task strip, the last five event addresses, and a linked summary only at the end', () => {
    const { source, host, q, refresh } = render(146);
    expect(host.querySelectorAll('.flow')).toHaveLength(1);
    expect(q('[data-flow=completed]').textContent).toContain('6 of 12');
    expect(q('[data-flow=failed]').textContent).toContain('3 of 12');
    // Consecutive events of one type collapse into one counted row; each row links its newest event.
    expect([...host.querySelectorAll('.recent li a')].map(a => a.textContent)).toEqual(['#146', '#145', '#144', '#141', '#138']);
    expect(q('.recent a').getAttribute('href')).toContain('at=146');
    expect(q('.recent a').getAttribute('aria-label')).toBe('Show event 146 in Events');
    expect(host.querySelectorAll('.recent li span')[2].textContent!.replace(/\s+/g, ' ').trim()).toBe('Message acknowledged · 3 events from #142');
    expect(host.querySelectorAll('.recent li')[1].textContent).toContain('Message sent · To commander: Relay restart check');
    expect(q('.recent').textContent).not.toContain('commander commander');
    const summary = q('[data-run-summary]');
    expect(summary.textContent!.replace(/\s+/g, ' ')).toContain('6 completed · 3 failed · 3 leases expired and re-issued · 1 controller exhausted');
    expect(summary.querySelectorAll('a')).toHaveLength(4);
    source.seek(145); refresh();
    expect(host.querySelector('[data-run-summary]')).toBeNull();
  });

  it('keeps #71-#73 free of a transient stall and shows the settled QA onset at #91', () => {
    const { source, host, q, refresh } = render(71, 'scenario');
    for (const cursor of [71, 72, 73, 87, 90]) {
      source.seek(cursor); refresh();
      expect(host.querySelector('[data-attention=stall]')).toBeNull();
    }
    source.seek(91); refresh();
    expect(q('[data-attention=stall]').textContent).toContain('since #91');
    expect(q('[data-attention=stall]').textContent).toContain('Warning:');
    expect(host.querySelector('[data-health=clear]')).toBeNull();
  });
});
