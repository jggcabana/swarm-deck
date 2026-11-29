import { Component, computed, ElementRef, input, viewChild } from '@angular/core';

/** Product terms copied from Relay's owner-approved docs/GLOSSARY.md (REL-022). */
export const GLOSSARY = [
  ['Lease', "A worker's time-limited right to work a task, kept alive by heartbeats."],
  ['Attempt', 'One try at a task. Each lease is one attempt.'],
  ['Fence (fencing token)', 'The attempt number. A report carrying an older number is rejected as stale. This event stream omits the numeric fencing token.'],
  ['Slate', 'The leases a worker holds right now.'],
  ['Worker state', 'One of online, offline, paused, draining or exhausted.'],
  ['Controller', 'A worker with role controller: one per machine, an Opus session running in the target repo. It holds a slate and starts sub-agents. Never the relay server.'],
  ['Sub-agent', 'A cheaper model session (sol6.1) that a controller starts for one task. It never registers or holds a token, and appears only in heartbeat load and progress reports.'],
  ['Board item', 'One entry on the board. A Ready item becomes a task when the board adapter imports it.'],
  ['Simulated vs recorded', 'The simulator is the mock worker program, with scripted behaviours (succeed, fail, stall, hang, exhaustion). Nothing it does executes real work. Recorded means events captured from a Relay server run; that run may contain simulated workers.'],
] as const;

@Component({
  selector: 'app-glossary',
  template: `
    <button #opener type="button" class="trigger" aria-haspopup="dialog" (click)="open()">Glossary</button>
    <dialog #dialog aria-labelledby="glossary-title" (keydown)="$event.stopPropagation()" (keydown.escape)="close($event)" (close)="restoreFocus()">
      <header><h2 id="glossary-title" #heading tabindex="-1">Glossary</h2><button type="button" class="button button-quiet" (click)="close()">Close glossary</button></header>
      <dl>@for (entry of entries(); track entry[0]) { <dt>{{ entry[0] }}</dt><dd>{{ entry[1] }}</dd> }</dl>
    </dialog>
  `,
  styles: `
    :host { display: inline-flex; }
    .trigger { min-block-size: 2rem; padding: 0 var(--space-2); border: 1px solid var(--band-ink-2);
      border-radius: var(--radius-control); color: var(--band-ink); background: var(--band); font: inherit; cursor: pointer; }
    .trigger:hover { border-color: var(--band-ink); }
    .trigger:focus-visible { outline-color: var(--band-focus); }
    dialog { max-inline-size: min(40rem, calc(100vw - 2rem)); max-block-size: 80dvh; overflow: auto;
      padding: var(--space-5); border: 1px solid var(--edge); background: var(--panel); color: var(--ink); box-shadow: var(--shadow-overlay); }
    header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); }
    h2 { margin: 0; font-size: var(--text-lg); } dt { font-weight: var(--weight-bold); margin-block-start: var(--space-4); }
    dd { margin: var(--space-1) 0 0; max-inline-size: 70ch; }
  `,
})
export class Glossary {
  readonly live = input(false);
  protected readonly entries = computed(() => this.live() ? GLOSSARY.filter(([term]) => term !== 'Simulated vs recorded') : GLOSSARY);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected open(): void { this.dialog().nativeElement.showModal(); this.heading().nativeElement.focus(); }
  protected close(event?: Event): void { event?.preventDefault(); event?.stopPropagation(); this.dialog().nativeElement.close(); this.restoreFocus(); }
  protected restoreFocus(): void { this.opener().nativeElement.focus(); }
}
