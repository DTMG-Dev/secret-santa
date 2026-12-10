import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { Rule, RuleType } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AdminStore } from './admin-store';

@Component({
  selector: 'app-rules-panel',
  imports: [FormsModule],
  template: `
    <h2>Rules</h2>
    @if (store.locked()) {
      <div class="alert" role="status">🔒 The draw is locked. Unlock it on the Draw tab to change rules.</div>
    }

    <fieldset class="opts" [disabled]="store.locked()">
      <legend>Options</legend>
      <label class="check">
        <input type="checkbox" [checked]="store.event()?.options?.noMutual" (change)="setOption('noMutual', $any($event.target).checked)" />
        <span><strong>No mutual pairs</strong><br /><span class="muted">If A gives to B, B never gives to A. (A single circle of 3+ people guarantees this.)</span></span>
      </label>
      <label class="check">
        <input type="checkbox" [checked]="store.event()?.options?.avoidSameTeam" (change)="setOption('avoidSameTeam', $any($event.target).checked)" />
        <span><strong>Avoid same team</strong><br /><span class="muted">Nobody gives to someone on their own team. Fixed pairs override this.</span></span>
      </label>
    </fieldset>

    <form (ngSubmit)="add()" class="add">
      <fieldset [disabled]="store.locked() || people().length < 2">
        <legend>Add a rule</legend>
        <div class="row">
          <div class="field">
            <label for="r-giver">Giver</label>
            <select id="r-giver" name="giver" [(ngModel)]="giver" required>
              <option value="" disabled>Choose…</option>
              @for (p of people(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }
            </select>
          </div>
          <div class="field type">
            <label for="r-type">Rule</label>
            <select id="r-type" name="type" [(ngModel)]="type">
              <option value="exclusion">must NOT give to</option>
              <option value="fixed">MUST give to</option>
            </select>
          </div>
          <div class="field">
            <label for="r-receiver">Receiver</label>
            <select id="r-receiver" name="receiver" [(ngModel)]="receiver" required>
              <option value="" disabled>Choose…</option>
              @for (p of people(); track p.id) {
                <option [value]="p.id" [disabled]="p.id === giver">{{ p.name }}</option>
              }
            </select>
          </div>
        </div>
        @if (type === 'exclusion') {
          <label class="check">
            <input type="checkbox" name="twoWay" [(ngModel)]="twoWay" />
            <span>Two-way (neither gives to the other)</span>
          </label>
        }
        <button class="btn primary" type="submit" [disabled]="busy() || !giver || !receiver || giver === receiver">Add rule</button>
      </fieldset>
    </form>

    <h3>Exclusions ({{ exclusions().length }})</h3>
    @if (exclusions().length) {
      <ul class="rules">
        @for (r of exclusions(); track r.id) {
          <li>
            <span>
              <strong>{{ store.nameOf(r.giver) }}</strong> {{ r.twoWay ? '⇎' : '↛' }}
              <strong>{{ store.nameOf(r.receiver) }}</strong>
              @if (r.twoWay) { <span class="badge">two-way</span> }
            </span>
            <button type="button" class="btn small danger" (click)="remove(r)" [disabled]="store.locked()" [attr.aria-label]="'Delete rule ' + describe(r)">Delete</button>
          </li>
        }
      </ul>
    } @else {
      <p class="muted">None.</p>
    }

    <h3>Fixed pairs ({{ fixed().length }})</h3>
    @if (fixed().length) {
      <ul class="rules">
        @for (r of fixed(); track r.id) {
          <li>
            <span><strong>{{ store.nameOf(r.giver) }}</strong> → <strong>{{ store.nameOf(r.receiver) }}</strong></span>
            <button type="button" class="btn small danger" (click)="remove(r)" [disabled]="store.locked()" [attr.aria-label]="'Delete rule ' + describe(r)">Delete</button>
          </li>
        }
      </ul>
    } @else {
      <p class="muted">None.</p>
    }
  `,
  styles: `
    fieldset { border: 1px solid var(--line); border-radius: 12px; padding: 1rem 1.25rem; margin: 0 0 1.25rem; }
    legend { font-weight: 700; color: var(--pine-700); padding: 0 0.4rem; }
    .type { flex: 0 1 12rem !important; }
    .rules { list-style: none; padding: 0; margin: 0 0 1.5rem; border: 1px solid var(--line); border-radius: 10px; }
    .rules li { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.5rem 0.75rem; border-bottom: 1px solid var(--line); }
    .rules li:last-child { border-bottom: none; }
  `,
})
export class RulesPanel {
  private api = inject(ApiService);
  protected store = inject(AdminStore);
  private toast = inject(ToastService);
  protected busy = signal(false);
  protected giver = '';
  protected receiver = '';
  protected type: RuleType = 'exclusion';
  protected twoWay = true;

  protected people = computed(() => this.store.participants());
  protected exclusions = computed(() => this.store.rules().filter((r) => r.type === 'exclusion'));
  protected fixed = computed(() => this.store.rules().filter((r) => r.type === 'fixed'));

  describe(r: Rule) {
    return `${this.store.nameOf(r.giver)} ${r.type === 'fixed' ? 'must give to' : 'must not give to'} ${this.store.nameOf(r.receiver)}`;
  }

  async setOption(key: 'noMutual' | 'avoidSameTeam', value: boolean) {
    try {
      this.store.event.set(await this.api.updateOptions({ [key]: value }));
      this.toast.show('Option saved');
    } catch (e) {
      this.store.fail(e);
      await this.store.reloadEvent();
    }
  }

  async add() {
    this.busy.set(true);
    try {
      await this.api.addRule({ type: this.type, giver: this.giver, receiver: this.receiver, twoWay: this.type === 'exclusion' && this.twoWay });
      this.toast.show('Rule added');
      this.giver = this.receiver = '';
      await this.store.reloadRules();
    } catch (e) {
      this.store.fail(e);
    } finally {
      this.busy.set(false);
    }
  }

  async remove(r: Rule) {
    try {
      await this.api.removeRule(r.id);
      this.toast.show('Rule deleted');
      await this.store.reloadRules();
    } catch (e) {
      this.store.fail(e);
    }
  }
}
