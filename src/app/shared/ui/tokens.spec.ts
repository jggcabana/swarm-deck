import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles.css', 'utf8');
const declarations = (block: string) => new Map([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const light = declarations(/^:root\s*\{([^}]*)\}/m.exec(css)![1]);
const darkOverrides = declarations(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)![1]);
const dark = new Map([...light, ...darkOverrides]);

function resolve(theme: Map<string, string>, name: string, depth = 0): string {
  const value = theme.get(name);
  if (value === undefined || depth > 8) throw new Error(`Token ${name} is not defined`);
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  return alias ? resolve(theme, alias[1], depth + 1) : value;
}
/** WCAG 2.x relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Expected #RRGGBB, got ${hex}`);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(match[1].slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(theme: Map<string, string>, a: string, b: string): number {
  const [hi, lo] = [luminance(resolve(theme, a)), luminance(resolve(theme, b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const textTokens = ['--ink', '--ink-2', '--state-in-service', '--state-running', '--state-warning', '--state-error', '--state-unknown'];

describe('design tokens in src/styles.css', () => {
  it('overrides every concrete themed colour in dark, including the roots of derived colour aliases', () => {
    const colour = /^(#|rgba?\(|hsla?\(|oklch\(|color\()/i;
    const colours = [...light.keys()].filter(name => colour.test(resolve(light, name)));
    expect(colours.length).toBeGreaterThanOrEqual(15);
    for (const name of colours) {
      // Derived aliases intentionally inherit their dark-remapped root rather than duplicating a value.
      let root = name;
      for (let depth = 0; depth < 8; depth++) {
        const alias = /^var\((--[\w-]+)\)$/.exec(light.get(root)!);
        if (!alias) break;
        root = alias[1];
      }
      expect(darkOverrides.has(root), `${name} needs a dark override for ${root}`).toBe(true);
    }
  });
  it('declares spacing, radius, overlay shadow and motion tokens', () => {
    for (const name of ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6', '--space-8', '--space-12',
      '--row', '--rail', '--band-height', '--radius-control', '--radius-round', '--shadow-overlay', '--duration-fast', '--duration', '--ease-out']) {
      expect(light.has(name), name).toBe(true); expect(resolve(light, name).length, name).toBeGreaterThan(0);
    }
    expect(darkOverrides.has('--shadow-overlay')).toBe(true);
  });
  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    describe(`${name} theme`, () => {
      for (const token of textTokens) {
        for (const ground of ['--ground', '--panel']) {
          it(`${token} reaches 4.5:1 on ${ground}`, () => expect(contrast(theme, token, ground)).toBeGreaterThanOrEqual(4.5));
        }
      }
      it('band text reaches 4.5:1 on the band', () => {
        expect(contrast(theme, '--band-ink', '--band')).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme, '--band-ink-2', '--band')).toBeGreaterThanOrEqual(4.5);
      });
      it('focus rings reach 3:1 against ground, panel and band', () => {
        expect(contrast(theme, '--focus', '--ground')).toBeGreaterThanOrEqual(3);
        expect(contrast(theme, '--focus', '--panel')).toBeGreaterThanOrEqual(3);
        expect(contrast(theme, '--band-focus', '--band')).toBeGreaterThanOrEqual(3);
      });
      it('control edges reach 3:1 and selected text reaches 4.5:1', () => {
        expect(contrast(theme, '--edge', '--ground')).toBeGreaterThanOrEqual(3);
        expect(contrast(theme, '--edge', '--panel')).toBeGreaterThanOrEqual(3);
        expect(contrast(theme, '--selection-ink', '--selection')).toBeGreaterThanOrEqual(4.5);
      });
      it('keeps the band near-black', () => expect(luminance(resolve(theme, '--band'))).toBeLessThan(0.01));
    });
  }

  it('changes the ground in dark and keeps the legacy aliases resolving', () => {
    expect(resolve(dark, '--ground')).not.toBe(resolve(light, '--ground'));
    for (const legacy of ['--bg', '--fg', '--border', '--muted', '--success', '--running', '--warning', '--error']) {
      expect(resolve(light, legacy)).toMatch(/^#/);
      expect(resolve(dark, legacy)).toMatch(/^#/);
    }
  });

  it('uses the system sans for UI and monospace only through the data class', () => {
    expect(resolve(light, '--font-ui')).toMatch(/^system-ui, .*sans-serif$/);
    expect(css).toMatch(/body \{[^}]*font: [^;]*var\(--font-ui\)/);
    expect(css.match(/var\(--font-data\)/g)).toHaveLength(1);
    expect(css).toMatch(/\.data \{[^}]*var\(--font-data\)[^}]*tabular-nums/);
  });

  it('themes selection, focus, scrollbars and caret from tokens', () => {
    expect(css).toMatch(/::selection \{[^}]*var\(--selection\)/);
    expect(css).toMatch(/:focus-visible \{[^}]*var\(--focus\)/);
    expect(css).toMatch(/scrollbar-color: var\(--edge\)/);
    expect(css).toMatch(/caret-color: var\(--ink\)/);
  });
});
