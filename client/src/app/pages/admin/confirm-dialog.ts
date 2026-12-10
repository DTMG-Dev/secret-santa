import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmOptions } from './admin-store';

/** Accessible modal confirm based on the native <dialog> element (focus trap + Esc built in). */
@Component({
  selector: 'app-confirm-dialog',
  imports: [FormsModule],
  template: `
    <dialog #dlg class="modal" aria-labelledby="confirm-title" (close)="onClose()">
      @if (opts(); as o) {
        <form method="dialog" (submit)="$event.preventDefault(); ok()">
          <h2 id="confirm-title">{{ o.title }}</h2>
          <p>{{ o.message }}</p>
          @if (o.typeToConfirm) {
            <div class="field">
              <label for="confirm-word">Type <strong>{{ o.typeToConfirm }}</strong> to confirm</label>
              <input id="confirm-word" name="word" type="text" autocomplete="off" [(ngModel)]="word" />
            </div>
          }
          <div class="buttons">
            <button type="button" class="btn ghost" (click)="cancel()">Cancel</button>
            <button type="submit" class="btn" [class.primary]="o.danger" [class.gold]="!o.danger" [disabled]="!!o.typeToConfirm && word !== o.typeToConfirm">
              {{ o.confirmLabel }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    .buttons { display: flex; justify-content: flex-end; gap: 0.5rem; flex-wrap: wrap; margin-top: 1rem; }
  `,
})
export class ConfirmDialog {
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected opts = signal<ConfirmOptions | null>(null);
  protected word = '';
  private resolve?: (v: boolean) => void;
  private result = false;

  open(o: ConfirmOptions): Promise<boolean> {
    this.opts.set(o);
    this.word = '';
    this.result = false;
    this.dlg().nativeElement.showModal();
    return new Promise((r) => (this.resolve = r));
  }
  ok() {
    const o = this.opts();
    if (o?.typeToConfirm && this.word !== o.typeToConfirm) return;
    this.result = true;
    this.dlg().nativeElement.close();
  }
  cancel() {
    this.dlg().nativeElement.close();
  }
  onClose() {
    this.resolve?.(this.result);
    this.resolve = undefined;
  }
}
