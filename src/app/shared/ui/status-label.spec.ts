import { TestBed } from '@angular/core/testing';
import { describeStatus, STATUS_MARKS, StatusLabel } from './status-label';

describe('StatusLabel', () => {
  const render = (state: string | null | undefined) => {
    const fixture = TestBed.createComponent(StatusLabel);
    fixture.componentRef.setInput('state', state);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('maps domain states to the world vocabulary and a tone', () => {
    const cases: [string, string, string][] = [
      ['online', 'In service', 'in-service'], ['busy', 'Running', 'running'], ['running', 'Running', 'running'],
      ['idle', 'Idle', 'neutral'], ['stalled', 'Stalled', 'warning'], ['paused', 'Paused', 'warning'],
      ['draining', 'Draining', 'warning'], ['exhausted', 'Exhausted', 'error'], ['offline', 'Offline', 'error'],
      ['unknown', 'Unknown', 'unknown'], ['awaiting approval', 'Awaiting approval', 'warning'], ['failed', 'Failed', 'error'],
      ['superseded', 'Superseded', 'neutral'], ['queued', 'Queued', 'neutral'], ['leased', 'Leased', 'running'],
      ['completed', 'Completed', 'in-service'], ['cancelled', 'Cancelled', 'neutral'], ['blocked', 'Blocked', 'warning'],
      ['expired', 'Expired', 'warning'], ['initializing', 'Starting', 'running'],
    ];
    for (const [state, word, tone] of cases) expect(describeStatus(state)).toEqual({ word, tone });
  });

  it('always renders the word with a tone and a shape mark', () => {
    const host = render('stalled');
    expect(host.textContent?.trim()).toBe('Stalled');
    expect(host.dataset['tone']).toBe('warning');
    expect(host.dataset['state']).toBe('stalled');
    expect(host.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('path')?.getAttribute('d')).toBe(STATUS_MARKS.warning);
  });

  it('gives each tone its own shape', () => {
    expect(new Set(Object.values(STATUS_MARKS)).size).toBe(Object.keys(STATUS_MARKS).length);
  });

  it('reads missing, unrecognised and prototype keys as Unknown', () => {
    for (const state of [null, undefined, '', 'rebooting', '__proto__', 'toString']) {
      expect(describeStatus(state)).toEqual({ word: 'Unknown', tone: 'unknown' });
    }
    const host = render(null);
    expect(host.textContent?.trim()).toBe('Unknown');
    expect(host.dataset['state']).toBe('unknown');
  });
});
