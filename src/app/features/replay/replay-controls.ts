import { Component, input } from '@angular/core';
import { ReplaySource } from './replay-source';

@Component({
  selector: 'app-replay-controls',
  styles: `
    :host { display: block; }
    h2 { font-size: 1rem; }
    [role=group] { display: flex; flex-wrap: wrap; gap: .5rem; }
    button { font: inherit; color: var(--fg); background: var(--bg); border: 1px solid var(--border); padding: .5rem .75rem; min-height: 44px; cursor: pointer; }
    button:disabled { opacity: .55; cursor: default; }
    button[aria-pressed=true] { border-color: var(--running); color: var(--running); }
    button:focus-visible { outline: 2px solid var(--running); outline-offset: 3px; }
  `,
  template: `
    <header>
      <h2>Replay controls</h2>
      <p>SIMULATION / REPLAY · {{ source().sourceLabel }}{{ source().synthetic ? ' · Synthetic' : '' }}</p>
      <p role="status">{{ source().playback() }} · {{ source().connection() }} · Event {{ source().cursor() }} / {{ source().total }}</p>
    </header>
    @if (source().connection() === 'closed') { <p role="alert">Replay disconnected. Reload to reconnect.</p> }
    <div role="group" aria-label="Replay controls">
      <button (click)="source().play()" [disabled]="source().playback() !== 'paused' || source().connection() === 'closed'">Play</button>
      <button (click)="source().pause()" [disabled]="source().playback() !== 'playing'">Pause</button>
      <button (click)="source().step()" [disabled]="source().playback() === 'ended' || source().connection() === 'closed'">Step</button>
      <button (click)="source().reset()" [disabled]="source().connection() === 'closed'">Reset</button>
      <span role="group" aria-label="Playback speed">
        @for (speed of speeds; track speed) {
          <button (click)="source().setSpeed(speed)" [attr.aria-pressed]="source().speed() === speed">{{ speed }}x</button>
        }
      </span>
    </div>
  `,
})
export class ReplayControls {
  readonly source = input.required<ReplaySource>();
  readonly speeds = [1, 2, 5] as const;
}
