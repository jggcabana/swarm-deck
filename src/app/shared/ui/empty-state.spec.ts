import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('shows the message and emits its optional action', () => {
    const fixture = TestBed.createComponent(EmptyState);
    fixture.componentRef.setInput('message', 'Machines appear here as the replay registers them.');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('p')?.textContent).toBe('Machines appear here as the replay registers them.');
    expect(host.querySelector('button')).toBeNull();
    let fired = 0;
    fixture.componentInstance.action.subscribe(() => fired++);
    fixture.componentRef.setInput('actionLabel', 'Step one event');
    fixture.detectChanges();
    const button = host.querySelector('button')!;
    expect(button.textContent?.trim()).toBe('Step one event');
    expect(button.type).toBe('button');
    button.click();
    expect(fired).toBe(1);
  });
});
