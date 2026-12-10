import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { formatDate } from '../../core/dates';
import { Participant } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AdminStore } from './admin-store';

@Component({
  selector: 'app-links-panel',
  template: `
    <div class="head">
      <div>
        <h2>Personal links</h2>
        <p class="muted">Send each person their own link (email, chat DM…). Anyone with a link can see that person's match, so don't share links in group channels.</p>
      </div>
      <button type="button" class="btn gold" (click)="exportCsv()" [disabled]="!store.participants().length">⬇ Export CSV</button>
    </div>

    <div class="toolbar">
      <span>
        <span class="badge ok">{{ viewed() }} viewed</span>
        <span class="badge">{{ store.participants().length - viewed() }} not yet</span>
      </span>
      <label class="sr-only" for="l-filter">Filter</label>
      <input id="l-filter" type="search" placeholder="Filter by name" [value]="filter()" (input)="filter.set($any($event.target).value)" />
    </div>

    <div class="table-wrap">
      <table class="data">
        <caption class="sr-only">Personal links</caption>
        <thead>
          <tr><th scope="col">Name</th><th scope="col">Personal link</th><th scope="col">Viewed?</th><th scope="col" class="actions"><span class="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          @for (p of filtered(); track p.id) {
            <tr>
              <td>{{ p.name }}</td>
              <td class="link-cell" [title]="p.link">{{ p.link }}</td>
              <td>
                @if (p.firstViewedAt) {
                  <span class="badge ok">Yes</span> <span class="muted small">{{ formatDate(p.firstViewedAt, true) }}</span>
                } @else {
                  <span class="badge">No</span>
                }
              </td>
              <td class="actions">
                <button type="button" class="btn small primary" (click)="copy(p)" [attr.aria-label]="'Copy link for ' + p.name">{{ copiedId() === p.id ? 'Copied ✓' : 'Copy' }}</button>
                <button type="button" class="btn small danger" (click)="regenerate(p)" [attr.aria-label]="'Regenerate link for ' + p.name">Regenerate</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="muted">No participants.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; align-items: flex-start; }
    .head p { max-width: 42rem; }
    .toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; align-items: center; margin: 0.5rem 0 0.75rem; }
    .toolbar input { max-width: 18rem; }
    .small { font-size: 0.8rem; }
  `,
})
export class LinksPanel {
  private api = inject(ApiService);
  protected store = inject(AdminStore);
  private toast = inject(ToastService);
  protected filter = signal('');
  protected copiedId = signal<string | null>(null);
  protected formatDate = formatDate;
  protected viewed = computed(() => this.store.participants().filter((p) => p.firstViewedAt).length);
  protected filtered = computed(() => {
    const q = this.filter().trim().toLowerCase();
    return this.store.participants().filter((p) => !q || p.name.toLowerCase().includes(q));
  });

  async copy(p: Participant) {
    try {
      await navigator.clipboard.writeText(p.link);
      this.copiedId.set(p.id);
      setTimeout(() => this.copiedId() === p.id && this.copiedId.set(null), 2000);
      this.toast.show(`Link for ${p.name} copied`);
    } catch {
      this.toast.error('Copy failed. Select the link and copy it manually.');
    }
  }

  async regenerate(p: Participant) {
    const ok = await this.store.confirm({
      title: `New link for ${p.name}?`,
      message: `Use this if ${p.name}'s link leaked. The old link stops working immediately and you'll need to send them the new one. Their match does not change.`,
      confirmLabel: 'Regenerate link',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.regenerateLink(p.id);
      await this.store.reloadParticipants();
      this.toast.show(`New link created for ${p.name}`);
    } catch (e) {
      this.store.fail(e);
    }
  }

  async exportCsv() {
    try {
      const csv = await this.api.linksCsv();
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'secret-santa-links.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      this.store.fail(e);
    }
  }
}
