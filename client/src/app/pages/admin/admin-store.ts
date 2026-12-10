import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService, describeError } from '../../core/api.service';
import { EventInfo, Participant, Rule } from '../../core/models';
import { ToastService } from '../../core/toast.service';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  /** If set, the user must type this exact word to confirm. */
  typeToConfirm?: string;
}

/** Shared state for the admin dashboard panels. */
@Injectable()
export class AdminStore {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  readonly event = signal<EventInfo | null>(null);
  readonly participants = signal<Participant[]>([]);
  readonly rules = signal<Rule[]>([]);
  readonly loading = signal(true);

  readonly byId = computed(() => new Map(this.participants().map((p) => [p.id, p])));
  readonly locked = computed(() => !!this.event()?.drawLocked);

  /** Registered by the dashboard's dialog component. */
  confirmFn: (o: ConfirmOptions) => Promise<boolean> = async (o) => window.confirm(o.message);

  confirm(o: ConfirmOptions) {
    return this.confirmFn(o);
  }

  async loadAll() {
    this.loading.set(true);
    try {
      const [ev, ps, rs] = await Promise.all([this.api.event(), this.api.participants(), this.api.rules()]);
      this.event.set(ev);
      this.participants.set(ps);
      this.rules.set(rs);
    } catch (e) {
      this.fail(e);
    } finally {
      this.loading.set(false);
    }
  }

  async reloadEvent() {
    this.event.set(await this.api.event());
  }
  async reloadParticipants() {
    const [ps, ev] = await Promise.all([this.api.participants(), this.api.event()]);
    this.participants.set(ps);
    this.event.set(ev);
  }
  async reloadRules() {
    const [rs, ev] = await Promise.all([this.api.rules(), this.api.event()]);
    this.rules.set(rs);
    this.event.set(ev);
  }

  nameOf(id: string) {
    return this.byId().get(id)?.name ?? '(removed)';
  }

  fail(e: unknown) {
    const d = describeError(e);
    this.toast.error(d.items.length ? `${d.message} ${d.items.join(' ')}` : d.message);
  }
}
