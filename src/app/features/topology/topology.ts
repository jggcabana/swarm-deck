import { Component, input } from '@angular/core';
import { DeckViews } from '../../shared/ui/view-selectors';

@Component({
  selector: 'app-topology',
  styleUrl: '../../shared/ui/panels.css',
  template: `
    <h2>02 / Topology</h2>
    <p>Replay controller / {{ controller().stream ?? 'waiting for stream' }}</p>
    <p>Sequence {{ controller().sequence }}</p>
    @for (machine of machines(); track machine.id) {
      <article>
        <h3>{{ machine.name ?? machine.id }} / {{ machine.id }}</h3>
        <span class="status" [attr.data-status]="machine.status">{{ machine.status }}</span>
        <ul>
          @for (agent of machine.agents; track agent.id) {
            <li>{{ agent.id }} / {{ agent.role ?? 'role unknown' }}
              <span class="status" [attr.data-status]="agent.status">{{ agent.status }}</span>
              @if (agent.workerState) { <span> / worker {{ agent.workerState }}</span> }
            </li>
          } @empty { <li>No agents registered</li> }
        </ul>
      </article>
    } @empty { <p>No machines registered. Step or play the replay.</p> }
  `,
})
export class Topology {
  readonly controller = input.required<DeckViews['controller']>();
  readonly machines = input.required<DeckViews['machines']>();
}
