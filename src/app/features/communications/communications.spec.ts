import { TestBed } from '@angular/core/testing';
import { Communications } from './communications';

describe('Communications timeline', () => {
  it('filters by machine and agent and holds scroll while paused, then resumes following', () => {
    const fixture = TestBed.createComponent(Communications);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('machines', []);
    const event = (id: string, machineId: string, agentId: string) => ({ id, sequence: Number(id),
      machineId, agentId, timestamp: '2026-01-01T00:00:00Z', type: 'AgentMessageSent', summary: `message ${id}` });
    fixture.componentRef.setInput('events', [event('1', 'alpha', 'a'), event('2', 'beta', 'b'), event('3', 'alpha', 'b')]);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const timeline = element.querySelector<HTMLElement>('.timeline')!;
    Object.defineProperty(timeline, 'scrollHeight', { configurable: true, value: 500 });
    component.machine.set('alpha'); component.agent.set('a'); fixture.detectChanges();
    expect(element.querySelectorAll('li')).toHaveLength(1);
    expect(timeline.textContent).toContain('message 1');
    const pause = element.querySelector('button')!;
    pause.click(); fixture.detectChanges();
    timeline.scrollTop = 12;
    component.agent.set(''); fixture.detectChanges();
    expect(element.querySelectorAll('li')).toHaveLength(2);
    expect(timeline.scrollTop).toBe(12);
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    pause.click(); fixture.detectChanges();
    expect(timeline.scrollTop).toBe(500);
    component.machine.set('missing'); fixture.detectChanges();
    expect(timeline.textContent).toContain('No communications match');
    fixture.destroy();
  });
});
