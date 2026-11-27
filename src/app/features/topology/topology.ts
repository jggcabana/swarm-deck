import { Component, input } from '@angular/core';
import { DeckViews } from '../../shared/ui/view-selectors';

@Component({
  selector: 'app-topology',
  styleUrl: '../../shared/ui/panels.css',
  template: `
    <h2>02 / Topology</h2>
    <p>Replay controller / {{ controller().stream ?? 'waiting for stream' }}</p>
    <p>Sequence {{ controller().sequence }}</p>
    @if (controller().gap; as gap) {
      <p role="alert">Gap detected: expected #{{ gap.expected }}, received #{{ gap.received }}. Replay is incomplete; reload a consistent snapshot.</p>
    }
    @if (controller().snapshotRequired) { <p role="alert">Inconsistent stream. Reload a consistent snapshot.</p> }
    @for (machine of machines(); track machine.id) {
      <article>
        <h3>{{ machine.name ?? machine.id }} / {{ machine.id }}</h3>
        <span class="status" [attr.data-status]="machine.status">{{ machine.status }}</span>
        @if (machine.reason) { <p>{{ machine.reason }}</p> }
        <h3>Agents and per-worker usage</h3>
        <ul>
          @for (agent of machine.agents; track agent.id) {
            <li>{{ agent.id }} / {{ agent.role ?? 'role unknown' }}
              <span class="status" [attr.data-status]="agent.status">{{ agent.status }}</span>
              @if (agent.status === 'stalled') { <p role="status">Warning: no task progress. Machine heartbeat: {{ machine.status }}.</p> }
              @if (agent.reason) { <p>{{ agent.reason }}</p> }
              @if (agent.workerState) { <span> / worker {{ agent.workerState }}</span> }
            <p>Usage: {{ agent.usageBand }} / {{ agent.usage.windowPercent === null ? 'unknown' : agent.usage.windowPercent + '%' }}
                / {{ agent.usage.source }} / {{ agent.usage.freshness }}</p>
              <p>Tokens in / out: {{ agent.usage.inputTokens ?? 'unknown' }} / {{ agent.usage.outputTokens ?? 'unknown' }}.
                New leases: {{ agent.newLeases }}.</p>
              <p>Usage as of {{ agent.usage.asOf ?? 'unknown' }}; resets {{ agent.usage.resetsAt ?? 'unknown' }}.</p>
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
