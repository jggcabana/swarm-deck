import { TestBed } from '@angular/core/testing';
import { bulletCode, MachineBullet } from './machine-bullet';

describe('MachineBullet', () => {
  it('is an ink disc whose accessible name is the machine name', () => {
    const fixture = TestBed.createComponent(MachineBullet);
    fixture.componentRef.setInput('name', 'shelf-mini');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('shelf-mini');
    expect(host.textContent?.trim()).toBe('S');
    fixture.componentRef.setInput('code', 'R2');
    fixture.componentRef.setInput('name', null);
    fixture.detectChanges();
    expect(host.getAttribute('aria-label')).toBe('unknown');
    expect(host.textContent?.trim()).toBe('R2');
  });

  it('derives a short line code from the first letter of the name, keeping a trailing number', () => {
    // The shipped machines read D, S, A and C, with no collisions.
    expect(['den-tower', 'shelf-mini', 'attic-laptop', 'commander'].map(bulletCode)).toEqual(['D', 'S', 'A', 'C']);
    expect(bulletCode('relay-vm')).toBe('R');
    expect(bulletCode('machine_103')).toBe('03');
    expect(bulletCode('attic-worker-1')).toBe('1');
    expect(bulletCode(undefined)).toBe('');
    expect(bulletCode('  ')).toBe('');
  });
});
