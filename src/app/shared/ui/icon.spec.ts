import { TestBed } from '@angular/core/testing';
import { Icon, ICON_PATHS, IconName } from './icon';

describe('Icon', () => {
  const render = (name: IconName, label?: string) => {
    const fixture = TestBed.createComponent(Icon);
    fixture.componentRef.setInput('name', name);
    if (label) fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('draws every icon as inline SVG with no glyph or emoji fallback', () => {
    expect(Object.keys(ICON_PATHS).sort()).toEqual(['chevron', 'close', 'menu', 'pause', 'play', 'reset', 'step']);
    for (const name of Object.keys(ICON_PATHS) as IconName[]) {
      const host = render(name);
      expect(host.querySelector('svg path')?.getAttribute('d')).toBe(ICON_PATHS[name]);
      expect(host.textContent?.trim()).toBe('');
      expect(host.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('exposes a name only when labelled', () => {
    const host = render('menu', 'Open menu');
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('Open menu');
    expect(host.hasAttribute('aria-hidden')).toBe(false);
  });
});
