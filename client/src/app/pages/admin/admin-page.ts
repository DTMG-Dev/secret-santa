import { Component, ElementRef, OnInit, inject, signal, viewChild, viewChildren } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { formatDate } from '../../core/dates';
import { AdminStore } from './admin-store';
import { ConfirmDialog } from './confirm-dialog';
import { EventPanel } from './event-panel';
import { ParticipantsPanel } from './participants-panel';
import { RulesPanel } from './rules-panel';
import { DrawPanel } from './draw-panel';
import { LinksPanel } from './links-panel';
import { ResultsPanel } from './results-panel';

type Tab = 'event' | 'participants' | 'rules' | 'draw' | 'links' | 'results';

@Component({
  selector: 'app-admin-page',
  imports: [ConfirmDialog, EventPanel, ParticipantsPanel, RulesPanel, DrawPanel, LinksPanel, ResultsPanel],
  providers: [AdminStore],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss',
})
export class AdminPage implements OnInit {
  protected store = inject(AdminStore);
  private api = inject(ApiService);
  private router = inject(Router);
  private dialog = viewChild.required(ConfirmDialog);
  private tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabBtn');

  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'event', label: 'Event' },
    { id: 'participants', label: 'Participants' },
    { id: 'rules', label: 'Rules' },
    { id: 'draw', label: 'Draw' },
    { id: 'links', label: 'Links' },
    { id: 'results', label: 'Results' },
  ];
  protected tab = signal<Tab>('participants');
  protected formatDate = formatDate;

  async ngOnInit() {
    this.store.confirmFn = (o) => this.dialog().open(o);
    await this.store.loadAll();
  }

  select(t: Tab) {
    this.tab.set(t);
  }

  /** WAI-ARIA tabs keyboard support: arrows, Home, End. */
  onTabKey(e: KeyboardEvent, i: number) {
    const n = this.tabs.length;
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % n;
    else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    this.select(this.tabs[next].id);
    this.tabButtons()[next]?.nativeElement.focus();
  }

  async logout() {
    try {
      await this.api.logout();
    } finally {
      await this.router.navigateByUrl('/admin/login');
    }
  }
}
