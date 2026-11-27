import { afterEveryRender, Component, computed, ElementRef, input, signal, viewChild } from '@angular/core';
import { DeckViews } from '../../shared/ui/view-selectors';

@Component({
  selector: 'app-communications',
  styleUrl: '../../shared/ui/panels.css',
  template: `
    <h2>03 / Communications</h2>
    <div class="filters">
      <label>Machine <select #machineFilter [value]="machine()" (change)="machine.set(machineFilter.value); agent.set('')">
        <option value="">All machines</option>
        @for (item of machines(); track item.id) { <option [value]="item.id">{{ item.id }}</option> }
      </select></label>
      <label>Agent <select #agentFilter [value]="agent()" (change)="agent.set(agentFilter.value)">
        <option value="">All agents</option>
        @for (id of agentIds(); track id) { <option [value]="id">{{ id }}</option> }
      </select></label>
      <button (click)="paused.set(!paused())" [attr.aria-pressed]="paused()">Pause auto-scroll</button>
    </div>
    <p>Auto-scroll {{ paused() ? 'paused' : 'following' }}. Lifecycle, messages, approvals, usage and controls in sequence order.</p>
    <div #timeline class="timeline" tabindex="0" role="region" aria-label="Communications timeline">
      <ol>
        @for (event of filtered(); track event.id) {
          <li><span>#{{ event.sequence }} / <time>{{ event.timestamp }}</time></span>
            <p>{{ event.type }} / {{ event.machineId || 'no machine' }} / {{ event.agentId || 'no agent' }}</p>
            <p>{{ event.summary }}</p></li>
        } @empty { <li>No communications match these filters.</li> }
      </ol>
    </div>
  `,
})
export class Communications {
  readonly events = input.required<DeckViews['communications']>();
  readonly machines = input.required<DeckViews['machines']>();
  readonly machine = signal('');
  readonly agent = signal('');
  readonly paused = signal(false);
  readonly agentIds = computed(() => [...new Set(this.machines()
    .filter(m => !this.machine() || m.id === this.machine()).flatMap(m => m.agents.map(a => a.id)))]);
  readonly filtered = computed(() => this.events().filter(event =>
    (!this.machine() || event.machineId === this.machine()) && (!this.agent() || event.agentId === this.agent())));
  private readonly timeline = viewChild<ElementRef<HTMLElement>>('timeline');
  private lastTail = '';
  private wasPaused = false;

  constructor() {
    afterEveryRender(() => {
      const events = this.filtered();
      const tail = events.at(-1)?.id ?? '';
      const element = this.timeline()?.nativeElement;
      if (!this.paused() && element && (tail !== this.lastTail || this.wasPaused)) {
        element.scrollTop = element.scrollHeight;
        this.lastTail = tail;
      }
      this.wasPaused = this.paused();
    });
  }
}
