import { TestBed } from '@angular/core/testing';
import { Slot, SlotStrip } from './slot-strip';

describe('SlotStrip', () => {
  const render = (held: Slot[], capacity: number | null) => {
    const fixture = TestBed.createComponent(SlotStrip);
    fixture.componentRef.setInput('held', held);
    fixture.componentRef.setInput('capacity', capacity);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders n of cap slots as filled and hollow cells with an accessible summary', () => {
    const host = render([{ label: 'work-1', href: '#/tasks?task=work-1' }, { label: 'work-2' }], 3);
    expect(host.querySelector('ol')?.getAttribute('aria-label')).toBe('2 of 3 slots held');
    expect(host.querySelectorAll('li.held')).toHaveLength(2);
    expect(host.querySelectorAll('li.free')).toHaveLength(1);
    const link = host.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('#/tasks?task=work-1');
    expect(link.textContent?.trim()).toBe('work-1');
    expect(link.title).toBe('work-1');
    expect(host.querySelectorAll('a')).toHaveLength(1);
    expect(host.querySelector('.num')?.textContent).toBe('2/3');
  });

  it('never invents capacity and shows over-held slates as they are', () => {
    let host = render([{}], null);
    expect(host.querySelector('ol')?.getAttribute('aria-label')).toBe('1 slot held, capacity unknown');
    expect(host.querySelectorAll('li.free')).toHaveLength(0);
    expect(host.querySelector('.num')?.textContent).toBe('1/unknown');
    host = render([{}, {}], 1);
    expect(host.querySelector('ol')?.getAttribute('aria-label')).toBe('2 of 1 slot held');
    expect(host.querySelectorAll('li.free')).toHaveLength(0);
    host = render([], 2);
    expect(host.querySelector('ol')?.getAttribute('aria-label')).toBe('0 of 2 slots held');
    expect(host.querySelectorAll('li.free')).toHaveLength(2);
  });
});
