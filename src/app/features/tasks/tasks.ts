import { Component, input } from '@angular/core';
import { DeckViews } from '../../shared/ui/view-selectors';

@Component({
  selector: 'app-tasks',
  styleUrl: '../../shared/ui/panels.css',
  template: `
    <h2>04 / Tasks & leases</h2>
    <p>Fence unavailable: the v0.1 event stream omits the numeric fencing token.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Task and lease table">
      <table>
        <caption>Task state and complete attempt history</caption>
        <thead><tr><th scope="col">Task / status</th><th scope="col">Owner (machine / agent)</th>
          <th scope="col">Attempt / status</th><th scope="col">Lease / fence</th><th scope="col">Expires at</th></tr></thead>
        <tbody>
          @for (task of tasks(); track task.id) {
            @for (attempt of task.attempts; track attempt.id) {
              <tr><th scope="row">{{ task.title ?? task.id }} / {{ task.id }}
                <span class="status" [attr.data-status]="task.status">{{ task.status }}</span></th>
                <td>{{ attempt.machineId }} / {{ attempt.agentId }}</td>
                <td>{{ attempt.id }} / {{ attempt.status }} / {{ attempt.current ? 'current' : 'historical' }}</td>
                <td>{{ attempt.leaseId }} / {{ attempt.fence ?? 'unavailable' }}</td><td>{{ attempt.expiresAt }}</td></tr>
            } @empty {
              <tr><th scope="row">{{ task.title ?? task.id }} / {{ task.id }} / {{ task.status }}</th>
                <td>Unassigned</td><td>No attempt</td><td>Unavailable</td><td>Unavailable</td></tr>
            }
          } @empty { <tr><td colspan="5">No tasks replayed.</td></tr> }
        </tbody>
      </table>
    </div>
  `,
})
export class Tasks { readonly tasks = input.required<DeckViews['tasks']>(); }
