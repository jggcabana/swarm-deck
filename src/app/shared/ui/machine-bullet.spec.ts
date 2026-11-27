import { TestBed } from '@angular/core/testing';
import { bulletCode, MachineBullet } from './machine-bullet';

describe('MachineBullet', () => {
  it('is an ink disc whose accessible name is the machine name', () => {
    const fixture = TestBed.createComponent(MachineBullet);
    fixture.componentRef.setInput('name', 'synthetic-machine-fleet-two');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('synthetic-machine-fleet-two');
    expect(host.textContent?.trim()).toBe('T');
    fixture.componentRef.setInput('code', 'R2');
    fixture.componentRef.setInput('name', null);
    fixture.detectChanges();
    expect(host.getAttribute('aria-label')).toBe('unknown');
    expect(host.textContent?.trim()).toBe('R2');
  });

  it('derives a short line code from the name', () => {
    expect(bulletCode('Synthetic laptop')).toBe('L');
    expect(bulletCode('relay-vm')).toBe('V');
    expect(bulletCode('machine_103')).toBe('03');
    expect(bulletCode(undefined)).toBe('');
  });
});
