import { afterEveryRender, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrivalFlash } from '../../shared/ui/arrival-flash';
import { arrivalKeys, QUIET_FRAME } from '../../shared/ui/event-motion';
import { DeckState } from '../../app.state';
import { emptyProjection, ProjectionState } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { replayOffset } from '../../shared/ui/format';
import { Icon } from '../../shared/ui/icon';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { InboxTab, inboxTab, selectInbox } from './inbox-selectors';

@Component({
  selector: 'app-inbox', imports: [ArrivalFlash, EmptyState, Icon, MachineBullet, RouterLink], styleUrl: './inbox.css',
  template: `
    <h2>Inbox</h2>
    <div role="tablist" aria-label="Messages">
      @for (name of tabs; track name) {
        <button #tabButton class="button" role="tab" [id]="'tab-' + name" [attr.aria-selected]="tab() === name"
          [attr.tabindex]="tab() === name ? 0 : -1" aria-controls="message-list" (click)="tab.set(name)"
          (keydown)="tabKey($event, name)">{{ name }} <span class="num">{{ count(name) }}</span></button>
      }
    </div>
    <label class="follow"><input #followInput type="checkbox" [checked]="follow()" (change)="follow.set(followInput.checked)" /> Follow new messages</label>
    <div class="layout">
      <div #list id="message-list" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()" tabindex="0" class="messages">
        @for (row of filtered(); track row.message.eventId) {
          <article [appArrival]="arrivals().get(row.message.eventId)" [attr.data-message]="row.message.sequence" [class.selected]="selected()?.message.eventId === row.message.eventId">
            <div class="meta"><strong [class.warning]="row.type === 'QUESTION' && row.acknowledged === false">{{ row.type }}</strong>
              <span class="people"><app-machine-bullet [name]="row.message.machineId" /><span>{{ row.sender }}</span><app-icon name="chevron" /><span>{{ row.recipient }}</span></span>
              <a class="data event-link" routerLink="/events" [queryParams]="{ at: row.message.sequence }" [attr.aria-label]="'Show event ' + row.message.sequence + ' in Events'">#{{ row.message.sequence }}</a>
              <time class="data" [title]="row.message.timestamp">{{ offset(row.message.timestamp, origin()) }}</time></div>
            <button class="summary" (click)="selection.set(row.message.eventId)" [attr.aria-pressed]="selected()?.message.eventId === row.message.eventId">{{ row.message.payload.summary }}</button>
            <div class="receipt">@if (row.taskHref) { <a [href]="row.taskHref">{{ row.taskLabel }}</a> } @else if (row.taskLabel) { <span>{{ row.taskLabel }}</span> }
              <span [class.warning]="row.acknowledged === false">{{ row.ackLabel }}</span></div>
          </article>
        } @empty { <app-empty-state [message]="emptyMessage()" /> }
      </div>
      <section aria-label="Message detail" class="detail">
        @if (selected(); as row) {
          <h3>{{ row.type }} from {{ row.sender }}</h3><p>{{ row.message.payload.summary }}</p>
          <dl><dt>Recipient</dt><dd>{{ row.recipient }}</dd><dt>Correlation</dt><dd>{{ row.message.correlationId ?? 'unknown' }}</dd>
            <dt>Message ID</dt><dd>{{ row.message.payload.messageId ?? 'unknown' }}</dd><dt>Acknowledgement</dt><dd>{{ row.ackLabel }}</dd></dl>
          @if (row.taskHref) { <a [href]="row.taskHref">{{ row.taskLabel }}</a> }
          <h3>Ack events</h3>
          @for (ack of row.acknowledgements; track ack.eventId) {
            <p>{{ ack.payload.recipientId }} <a class="data" routerLink="/events" [queryParams]="{ at: ack.sequence }" [attr.aria-label]="'Show event ' + ack.sequence + ' in Events'">#{{ ack.sequence }}</a> · {{ offset(ack.timestamp, origin()) }}</p>
          } @empty { <p>No acknowledgement event recorded.</p> }
        } @else { <app-empty-state message="Select a message to read its full summary and acknowledgement history." /> }
      </section>
    </div>
  `,
})
export class Inbox {
  private readonly motionDeck = inject(DeckState, { optional: true });
  protected readonly arrivals = arrivalKeys(() => this.rows().filter(row => row.acknowledged === false).map(row => row.message.eventId), () => this.motionDeck?.motion?.frame() ?? QUIET_FRAME);
  readonly projection = input<ProjectionState>(emptyProjection()); readonly origin = input<string | null>(null);
  readonly tab = signal<InboxTab>('All'); readonly follow = signal(true); readonly selection = signal<string | null>(null);
  readonly rows = computed(() => selectInbox(this.projection())); readonly filtered = computed(() => inboxTab(this.rows(), this.tab()));
  protected readonly tabs: InboxTab[] = ['All', 'Questions', 'Unacknowledged'];
  protected readonly selected = computed(() => this.filtered().find(row => row.message.eventId === this.selection()) ??
    this.filtered().filter(row => row.acknowledged === false).at(-1) ?? this.filtered()[0] ?? null);
  protected readonly offset = replayOffset;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private tail = ''; private wasFollowing = false;
  constructor() {
    afterEveryRender(() => {
      const tail = this.filtered().at(-1)?.message.eventId ?? '';
      const element = this.list()?.nativeElement;
      if (element && this.follow() && (tail !== this.tail || !this.wasFollowing)) { element.scrollTop = element.scrollHeight; this.tail = tail; }
      this.wasFollowing = this.follow();
    });
  }
  protected count(tab: InboxTab): number { return inboxTab(this.rows(), tab).length; }
  protected emptyMessage(): string {
    return !this.rows().length ? 'No messages yet. Controllers report here when they pick up work or need an answer.' :
      this.tab() === 'Unacknowledged' ? (this.rows().some(row => row.acknowledged === null)
        ? 'No confirmed unacknowledged messages. Some acknowledgement states are unknown.' : 'Every message has been acknowledged.') :
        'No questions have been replayed yet.';
  }
  protected tabKey(event: KeyboardEvent, name: InboxTab): void {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (this.tabs.indexOf(name) + delta + 3) % 3;
    this.tab.set(this.tabs[index]);
    const buttons = (event.currentTarget as HTMLElement).parentElement!.querySelectorAll<HTMLButtonElement>('[role=tab]');
    buttons[index].focus();
  }
}

@Component({ selector: 'app-inbox-page', imports: [Inbox],
  template: `<app-inbox [projection]="deck.source()?.projection() ?? empty" [origin]="deck.source()?.origin ?? null" />` })
export class InboxPage { protected readonly deck = inject(DeckState); protected readonly empty = emptyProjection(); }
