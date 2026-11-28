import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { emptyProjection } from '../../core/projections/state';
import { Inbox } from './inbox';
import { sample } from '../events/events-fixtures';
import { inboxFixture } from './inbox-fixtures';

function render(state = inboxFixture()) {
  const fixture = TestBed.createComponent(Inbox);
  fixture.componentRef.setInput('projection', state); fixture.componentRef.setInput('origin', '2026-01-01T00:00:00Z'); fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
}
describe('Inbox surface', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  it('renders counted tabs, sender/recipient, summary, task, ack state and canonical sequence/time', () => {
    const { element } = render();
    expect([...element.querySelectorAll('[role=tab]')].map(tab => tab.textContent?.trim())).toEqual(['All 1', 'Questions 1', 'Unacknowledged 1']);
    const row = element.querySelector('article')!;
    expect(row.textContent).toContain('QUESTION'); expect(row.textContent).toContain('controller-a'); expect(row.textContent).toContain('commander');
    expect(row.textContent).toContain('Awaiting ack'); expect(row.textContent).toContain('#1');
    expect(row.querySelector('time')?.textContent).toBe('+00:01.0'); expect(row.querySelector('.receipt a')?.getAttribute('href')).toBe('#/tasks?task=delivery');
    // Bullets that are rendered are shown.
    expect(row.querySelector('.people app-machine-bullet')).not.toBeNull();
    expect(row.querySelector('.warning')).not.toBeNull();
    expect(element.querySelector('.detail')?.textContent).toContain('May this synthetic task proceed?');
  });
  it('supports tab keyboard navigation, message detail and event navigation without live actions', () => {
    const { fixture, element } = render();
    const tabs = element.querySelectorAll<HTMLButtonElement>('[role=tab]');
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); fixture.detectChanges();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true'); expect(tabs[1].tabIndex).toBe(0);
    element.querySelector<HTMLButtonElement>('.summary')!.click(); fixture.detectChanges();
    expect(element.querySelector('.detail')?.textContent).toContain('May this synthetic task proceed?');
    expect(element.querySelector('.detail')?.textContent).toContain('Correlationunknown');
    // The #N control navigates, so it is a link named for where it goes, not a replay button.
    const show = element.querySelector<HTMLAnchorElement>('.meta a')!;
    expect([show.textContent, show.getAttribute('aria-label'), show.getAttribute('href')]).toEqual(['#1', 'Show event 1 in Events', '/events?at=1']);
    expect(element.querySelector('.meta button')).toBeNull();
    expect([...element.querySelectorAll('button')].some(b => ['Reply', 'Acknowledge'].includes(b.textContent!.trim()))).toBe(false);
  });
  it('teaches empty replay and distinguishes the acknowledged tab empty state', () => {
    const empty = render(emptyProjection()); expect(empty.element.textContent).toContain('No messages yet. Controllers report here when they pick up work or need an answer.'); empty.fixture.destroy();
    const { fixture, component, element } = render();
    component.tab.set('Questions'); fixture.detectChanges();
    expect(element.querySelector('article')).not.toBeNull();
    const acked = inboxFixture();
    acked.acknowledgements = [sample(2, { eventType: 'MessageAcknowledged', payload: { messageId: 'message', recipientId: 'commander' } }) as typeof acked.acknowledgements[number]];
    fixture.componentRef.setInput('projection', acked); component.tab.set('Unacknowledged'); fixture.detectChanges();
    expect(element.textContent).toContain('Every message has been acknowledged.');
    component.tab.set('All'); fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.summary')!.click(); fixture.detectChanges();
    expect(element.querySelector('.detail')?.textContent).toContain('Acked by commander · #2');
    fixture.componentRef.setInput('projection', { ...acked, messages: [] }); fixture.detectChanges();
    expect(element.querySelector('article')).toBeNull();
  });
  it('holds list scroll with Follow new messages off and resumes at the tail', () => {
    const { fixture, component, element } = render();
    const list = element.querySelector<HTMLElement>('.messages')!;
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 400 });
    component.follow.set(false); fixture.detectChanges(); list.scrollTop = 10;
    fixture.componentRef.setInput('projection', { ...inboxFixture() }); fixture.detectChanges(); expect(list.scrollTop).toBe(10);
    component.follow.set(true); fixture.detectChanges(); expect(list.scrollTop).toBe(400);
  });
});
