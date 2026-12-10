import { Component, computed, inject, signal } from '@angular/core';
import { ApiService, describeError } from '../../core/api.service';
import { formatDate } from '../../core/dates';
import { ToastService } from '../../core/toast.service';
import { AdminStore } from './admin-store';

@Component({
  selector: 'app-draw-panel',
  template: `
    <h2>Draw names</h2>
    <p class="muted">
      The draw makes one big circle (A → B → C → … → A): everyone gives exactly one gift and receives exactly one.
      Uses cryptographically secure randomness. Fixed pairs are always kept. Personal links never change when you re-draw.
    </p>

    @if (error(); as err) {
      <div class="alert error" role="alert">
        <strong>{{ err.message }}</strong>
        @if (err.items.length) {
          <ul>@for (i of err.items; track $index) { <li>{{ i }}</li> }</ul>
        }
      </div>
    }

    @if (ev(); as e) {
      <div class="state">
        @if (e.drawLocked) {
          <span class="badge red">🔒 Locked</span> The draw is final. Re-drawing is disabled until you unlock it.
        } @else if (e.drawn) {
          <span class="badge ok">Drawn</span> {{ formatDate(e.lastDrawAt, true) }}
          @if (e.drawStale) { <span class="badge warn">Rules changed since: re-draw recommended</span> }
        } @else {
          <span class="badge">Not drawn yet</span>
        }
      </div>

      <div class="buttons">
        @if (!e.drawLocked) {
          <button type="button" class="btn primary" (click)="run()" [disabled]="busy() || count() < 2">
            {{ busy() ? 'Drawing…' : e.drawn ? '🔀 Re-draw' : '🎲 Draw names' }}
          </button>
          @if (e.drawn) {
            <button type="button" class="btn gold" (click)="lock()" [disabled]="busy()">🔒 Lock draw</button>
          }
        } @else {
          <button type="button" class="btn danger" (click)="unlock()" [disabled]="busy()">Unlock draw…</button>
        }
      </div>
      @if (count() < 3) {
        <p class="muted">Add at least 3 participants to draw.</p>
      }

      <h3>Draw history</h3>
      @if (e.drawLog.length) {
        <ol class="log" reversed>
          @for (t of reversedLog(); track $index) { <li>{{ formatDate(t, true) }}</li> }
        </ol>
      } @else {
        <p class="muted">No draws yet.</p>
      }
    }
  `,
  styles: `
    .state { margin: 1rem 0; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .buttons { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.5rem; }
    .log { padding-left: 1.5rem; color: var(--muted); }
  `,
})
export class DrawPanel {
  private api = inject(ApiService);
  private store = inject(AdminStore);
  private toast = inject(ToastService);
  protected busy = signal(false);
  protected error = signal<{ message: string; items: string[] } | null>(null);
  protected ev = this.store.event;
  protected count = computed(() => this.store.participants().length);
  protected reversedLog = computed(() => [...(this.ev()?.drawLog ?? [])].reverse());
  protected formatDate = formatDate;

  async run() {
    const ev = this.ev();
    if (ev?.drawn) {
      const viewed = ev.viewedCount ?? 0;
      const ok = await this.store.confirm({
        title: 'Re-draw names?',
        message:
          'Everyone except fixed pairs gets a new match. Links stay the same.' +
          (viewed ? ` Warning: ${viewed} people have already seen their match and it will change.` : ''),
        confirmLabel: 'Re-draw',
        danger: viewed > 0,
      });
      if (!ok) return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.api.draw();
      this.store.event.set(r.event);
      await this.store.reloadEvent();
      this.toast.show(`Names drawn for ${r.count} people 🎉`);
    } catch (e) {
      this.error.set(describeError(e));
    } finally {
      this.busy.set(false);
    }
  }

  async lock() {
    const ok = await this.store.confirm({
      title: 'Lock the draw?',
      message: 'Locking prevents accidental re-draws and changes to people or rules. You can unlock later if you really need to.',
      confirmLabel: 'Lock',
    });
    if (!ok) return;
    await this.act(() => this.api.lock(), 'Draw locked 🔒');
  }

  async unlock() {
    const ok = await this.store.confirm({
      title: 'Unlock the draw?',
      message: 'Unlocking allows re-drawing, which would change matches people may have already seen.',
      confirmLabel: 'Unlock',
      danger: true,
      typeToConfirm: 'UNLOCK',
    });
    if (!ok) return;
    await this.act(() => this.api.unlock(), 'Draw unlocked');
  }

  private async act(fn: () => Promise<unknown>, msg: string) {
    this.busy.set(true);
    try {
      await fn();
      await this.store.reloadEvent();
      this.toast.show(msg);
    } catch (e) {
      this.store.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
}
