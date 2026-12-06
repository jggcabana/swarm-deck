/**
 * Test stand-in for `<svz-fleet>`: the specs cover Deck's wiring, not SwarmViz rendering (SwarmViz tests that).
 * Spec files share one custom-element registry, so every spec that renders the stage imports this first; the real
 * element's definition is idempotent and then leaves the stub in place. Imported only by specs, never bundled.
 */
export class StubFleet extends HTMLElement {
  dataCalls: { machines: { id: string }[] }[] = [];
  pushed: { type: string }[][] = [];
  options: { motion?: string; now?: () => number; staleAfterMs?: number } = {};
  state = { agents: new Map<string, unknown>() };
  set data(value: { machines: { id: string }[] }) { this.dataCalls.push(value); }
  push(...events: { type: string }[]): void { this.pushed.push(events); }
  refreshTheme(): void { /* no theme to redraw */ }
}
if (!customElements.get('svz-fleet')) customElements.define('svz-fleet', StubFleet);
