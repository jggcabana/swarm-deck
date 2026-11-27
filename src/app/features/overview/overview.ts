import { Component, input } from '@angular/core';
import { DeckViews } from '../../shared/ui/view-selectors';

@Component({
  selector: 'app-overview',
  styleUrl: '../../shared/ui/panels.css',
  template: `
    <h2>01 / Overview</h2>
    <dl class="kpis">
      <div><dt>Machines online</dt><dd data-kpi="machines">{{ kpis().machines.online }}</dd></div>
      <div><dt>Agents busy</dt><dd data-kpi="busy">{{ kpis().agents.busy }}</dd></div>
      <div><dt>Tasks queued</dt><dd>{{ kpis().tasks.queued }}</dd></div>
      <div><dt>Tasks completed</dt><dd>{{ kpis().tasks.completed }}</dd></div>
      <div><dt>Pending approvals</dt><dd>{{ kpis().pendingApprovals }}</dd></div>
      <div><dt>Messages</dt><dd>{{ kpis().messages }}</dd></div>
      <div><dt>Busy / online agents</dt><dd>{{ kpis().utilization.label }}</dd></div>
    </dl>
    <p>As of {{ kpis().asOf ?? 'no events replayed' }}</p>
  `,
})
export class Overview { readonly kpis = input.required<DeckViews['kpis']>(); }
