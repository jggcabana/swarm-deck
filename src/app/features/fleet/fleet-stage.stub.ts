/** The surface of the test stand-in for `<svz-fleet>`: the specs cover Deck's wiring, not SwarmViz rendering (SwarmViz tests that). */
export interface StubFleet extends HTMLElement {
  dataCalls: { machines: { id: string }[] }[];
  pushed: { type: string }[][];
  options: { motion?: string; now?: () => number; staleAfterMs?: number };
  state: { agents: Map<string, unknown> };
}

/**
 * Registers the stub as `<svz-fleet>`. Called from src/test-setup.ts before every spec file: spec files can share
 * a worker and its module cache while each file gets a fresh DOM, so a definition made at import time does not carry
 * over. The class is built against the current window's HTMLElement for the same reason. The real element's definition
 * is idempotent and then leaves the stub in place. Imported only by specs, never bundled.
 */
export function defineStubFleet(): void {
  if (customElements.get('svz-fleet')) return;
  class Stub extends HTMLElement {
    dataCalls: { machines: { id: string }[] }[] = [];
    pushed: { type: string }[][] = [];
    options: { motion?: string; now?: () => number; staleAfterMs?: number } = {};
    state = { agents: new Map<string, unknown>() };
    set data(value: { machines: { id: string }[] }) { this.dataCalls.push(value); }
    push(...events: { type: string }[]): void { this.pushed.push(events); }
    refreshTheme(): void { /* no theme to redraw */ }
  }
  customElements.define('svz-fleet', Stub);
}
