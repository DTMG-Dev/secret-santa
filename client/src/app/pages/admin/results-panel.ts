import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { ResultRow } from '../../core/models';
import { AdminStore } from './admin-store';

/** Full giver → receiver list. Hidden by default and never kept after leaving the tab. */
@Component({
  selector: 'app-results-panel',
  template: `
    <h2>Full results</h2>
    <p class="muted">Only you can see this. It stays hidden until you reveal it, so it isn't shown on screen by accident.</p>

    @if (!store.event()?.drawn) {
      <p class="muted">Names haven't been drawn yet.</p>
    } @else {
      <button type="button" class="btn" [class.primary]="!revealed()" [class.ghost]="revealed()" [attr.aria-pressed]="revealed()" (click)="toggle()" [disabled]="busy()">
        {{ revealed() ? '🙈 Hide results' : '👀 Reveal results' }}
      </button>

      @if (revealed()) {
        <div class="toolbar">
          <label class="sr-only" for="res-search">Search results</label>
          <input id="res-search" type="search" placeholder="Search giver or receiver" [value]="q()" (input)="q.set($any($event.target).value)" />
          <span class="muted">{{ filtered().length }} of {{ rows().length }}</span>
        </div>
        <div class="table-wrap">
          <table class="data">
            <caption class="sr-only">Who gives to whom</caption>
            <thead><tr><th scope="col">Giver</th><th scope="col" aria-hidden="true"></th><th scope="col">Receiver</th></tr></thead>
            <tbody>
              @for (r of filtered(); track r.giver.id) {
                <tr>
                  <td>{{ r.giver.name }} @if (r.giver.team) { <span class="muted">· {{ r.giver.team }}</span> }</td>
                  <td aria-hidden="true">→</td>
                  <td>{{ r.receiver.name }} @if (r.receiver.team) { <span class="muted">· {{ r.receiver.team }}</span> }</td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="muted">No matches.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    }
  `,
  styles: `.toolbar { display: flex; gap: 0.75rem; align-items: center; margin: 1rem 0 0.75rem; } .toolbar input { max-width: 20rem; }`,
})
export class ResultsPanel implements OnDestroy {
  private api = inject(ApiService);
  protected store = inject(AdminStore);
  protected revealed = signal(false);
  protected busy = signal(false);
  protected rows = signal<ResultRow[]>([]);
  protected q = signal('');
  protected filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.rows().filter((r) => !q || r.giver.name.toLowerCase().includes(q) || r.receiver.name.toLowerCase().includes(q));
  });

  async toggle() {
    if (this.revealed()) {
      this.revealed.set(false);
      this.rows.set([]);
      return;
    }
    this.busy.set(true);
    try {
      this.rows.set(await this.api.results());
      this.revealed.set(true);
    } catch (e) {
      this.store.fail(e);
    } finally {
      this.busy.set(false);
    }
  }

  ngOnDestroy() {
    this.rows.set([]);
  }
}
