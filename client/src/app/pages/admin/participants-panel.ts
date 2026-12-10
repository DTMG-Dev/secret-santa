import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, describeError } from '../../core/api.service';
import { Participant } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AdminStore } from './admin-store';

@Component({
  selector: 'app-participants-panel',
  imports: [FormsModule],
  templateUrl: './participants-panel.html',
  styles: `
    .grid { display: grid; gap: 1.5rem; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); margin-bottom: 1.5rem; }
    fieldset { border: 1px solid var(--line); border-radius: 12px; padding: 1rem 1.25rem; margin: 0; }
    legend { font-weight: 700; color: var(--pine-700); padding: 0 0.4rem; }
    .mode { display: flex; gap: 1rem; margin-bottom: 0.75rem; }
    .mode label { display: flex; gap: 0.35rem; align-items: center; cursor: pointer; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: space-between; margin-bottom: 0.75rem; }
    .toolbar input { max-width: 18rem; }
    td input { min-height: 36px; padding: 0.3rem 0.5rem; }
    .file { font-size: 0.9rem; margin-bottom: 0.75rem; }
  `,
})
export class ParticipantsPanel {
  private api = inject(ApiService);
  protected store = inject(AdminStore);
  private toast = inject(ToastService);

  protected newP = { name: '', email: '', team: '' };
  protected bulkFormat: 'lines' | 'csv' = 'lines';
  protected bulkText = '';
  protected bulkErrors = signal<string[]>([]);
  protected busy = signal(false);
  protected filter = signal('');
  protected editingId = signal<string | null>(null);
  protected edit = { name: '', email: '', team: '' };

  protected filtered = computed(() => {
    const q = this.filter().trim().toLowerCase();
    const ps = this.store.participants();
    return q ? ps.filter((p) => `${p.name} ${p.email} ${p.team}`.toLowerCase().includes(q)) : ps;
  });

  private async confirmMembershipChange(): Promise<boolean> {
    const ev = this.store.event();
    if (!ev?.drawn || ev.drawLocked) return true;
    return this.store.confirm({
      title: 'Clear the current draw?',
      message: 'Names have already been drawn. Adding or removing people clears the draw, and you will need to run it again. Personal links stay the same.',
      confirmLabel: 'Continue',
      danger: true,
    });
  }

  async add() {
    if (!this.newP.name.trim() || !(await this.confirmMembershipChange())) return;
    this.busy.set(true);
    try {
      await this.api.addParticipant({ name: this.newP.name.trim(), email: this.newP.email.trim(), team: this.newP.team.trim() });
      this.toast.show(`Added ${this.newP.name.trim()}`);
      this.newP = { name: '', email: '', team: '' };
      await this.store.reloadParticipants();
      document.getElementById('p-name')?.focus();
    } catch (e) {
      this.store.fail(e);
    } finally {
      this.busy.set(false);
    }
  }

  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      this.toast.error('That file is too large (max 200 KB).');
      return;
    }
    this.bulkText = await file.text();
    this.bulkFormat = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'lines';
    input.value = '';
  }

  async bulkAdd() {
    if (!this.bulkText.trim() || !(await this.confirmMembershipChange())) return;
    this.busy.set(true);
    this.bulkErrors.set([]);
    try {
      const r = await this.api.bulkAdd(this.bulkFormat, this.bulkText);
      this.toast.show(`Added ${r.added} participant(s)${r.skipped.length ? `, skipped ${r.skipped.length} already on the list` : ''}.`);
      this.bulkText = '';
      await this.store.reloadParticipants();
    } catch (e) {
      const d = describeError(e);
      this.bulkErrors.set([d.message, ...d.items]);
    } finally {
      this.busy.set(false);
    }
  }

  startEdit(p: Participant) {
    this.editingId.set(p.id);
    this.edit = { name: p.name, email: p.email, team: p.team };
  }

  async saveEdit(p: Participant) {
    try {
      await this.api.updateParticipant(p.id, { name: this.edit.name.trim(), email: this.edit.email.trim(), team: this.edit.team.trim() });
      this.editingId.set(null);
      await this.store.reloadParticipants();
      this.toast.show('Saved');
    } catch (e) {
      this.store.fail(e);
    }
  }

  async remove(p: Participant) {
    const ev = this.store.event();
    const ok = await this.store.confirm({
      title: `Remove ${p.name}?`,
      message:
        `${p.name}'s personal link will stop working and any rules involving them are deleted.` +
        (ev?.drawn ? ' The current draw will be cleared and must be run again.' : ''),
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.removeParticipant(p.id);
      this.toast.show(`Removed ${p.name}`);
      await Promise.all([this.store.reloadParticipants(), this.store.reloadRules()]);
    } catch (e) {
      this.store.fail(e);
    }
  }
}
