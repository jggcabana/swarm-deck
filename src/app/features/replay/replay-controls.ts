import { Component, input } from '@angular/core';
import { ReplaySource } from './replay-source';

@Component({
  selector: 'app-replay-controls',
  template: `
    <header>
      <h2>Replay controls</h2>
      <p>SIMULATION / REPLAY · {{ source().sourceLabel }}{{ source().synthetic ? ' · Synthetic' : '' }}</p>
      <p role="status">{{ source().playback() }} · {{ source().connection() }} · Event {{ source().cursor() }} / {{ source().total }}</p>
    </header>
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
