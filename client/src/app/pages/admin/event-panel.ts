import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { toDateInput } from '../../core/dates';
import { ToastService } from '../../core/toast.service';
import { AdminStore } from './admin-store';

@Component({
  selector: 'app-event-panel',
  imports: [FormsModule],
  template: `
    <h2>Event details</h2>
    <p class="muted">Everything here except the name of their match is shown to participants on their personal page.</p>
    <form (ngSubmit)="save()" class="form">
      <div class="field">
        <label for="ev-name">Event name</label>
        <input id="ev-name" name="name" type="text" maxlength="120" required [(ngModel)]="name" />
      </div>
      <div class="row">
        <div class="field">
          <label for="ev-budget">Gift budget</label>
          <input id="ev-budget" name="budget" type="text" maxlength="60" placeholder="e.g. €25 or $30" [(ngModel)]="budget" />
        </div>
        <div class="field">
          <label for="ev-date">Exchange date</label>
          <input id="ev-date" name="date" type="date" [(ngModel)]="date" />
        </div>
      </div>
      <div class="field">
        <label for="ev-msg">Message to participants <span class="muted">(optional)</span></label>
        <textarea id="ev-msg" name="message" maxlength="1000" [(ngModel)]="message" placeholder="Where and when to bring gifts, theme ideas…"></textarea>
        <span class="hint">{{ message.length }}/1000</span>
      </div>
      <button class="btn primary" type="submit" [disabled]="busy() || !name.trim()">{{ busy() ? 'Saving…' : 'Save event' }}</button>
    </form>
  `,
  styles: `.form { max-width: 40rem; }`,
})
export class EventPanel implements OnInit {
  private api = inject(ApiService);
  private store = inject(AdminStore);
  private toast = inject(ToastService);
  protected busy = signal(false);
  protected name = '';
  protected budget = '';
  protected date = '';
  protected message = '';

  ngOnInit() {
    const ev = this.store.event();
    if (!ev) return;
    this.name = ev.name;
    this.budget = ev.budget;
    this.date = toDateInput(ev.exchangeDate);
    this.message = ev.message;
  }

  async save() {
    this.busy.set(true);
    try {
      await this.api.updateEvent({
        name: this.name.trim(),
        budget: this.budget.trim(),
        exchangeDate: this.date || null,
        message: this.message.trim(),
      });
      await this.store.reloadEvent();
      this.toast.show('Event saved');
    } catch (e) {
      this.store.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
}
