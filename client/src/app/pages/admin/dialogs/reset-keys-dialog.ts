import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { ApiService } from '../../../core/api.service';
import { DIALOG_STYLES, dialogError } from './shared';

export interface ResetKeysData {
  revealed: number;
  total: number;
}

/** Remove every santaKey (needs SANTAKEY_PASSWORD). Closes with a success message. */
@Component({
  selector: 'app-reset-keys-dialog',
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  styles: DIALOG_STYLES,
  template: `
    <h2 mat-dialog-title>♻️ Reset all santaKeys?</h2>
    <form #f="ngForm" (ngSubmit)="reset()" novalidate>
      <mat-dialog-content>
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        <div class="warn-box" role="alert">
          <span class="ico" aria-hidden="true">⚠️</span>
          <p>
            This removes the santaKey from <strong>all {{ data.total }} people</strong>
            ({{ data.revealed }} have revealed so far). Everyone will get a new random person when they next
            open their code or link. <strong>Current matches cannot be restored.</strong>
          </p>
        </div>
        <div class="stack">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>santaKey password</mat-label>
            <input
              matInput
              [type]="showPassword() ? 'text' : 'password'"
              name="password"
              [(ngModel)]="password"
              required
              autocomplete="off"
              cdkFocusInitial
            />
            <button
              matSuffix
              type="button"
              class="eye-btn"
              (click)="showPassword.set(!showPassword())"
              [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
            >
              {{ showPassword() ? '🙈' : '👁' }}
            </button>
            <mat-hint>SANTAKEY_PASSWORD from the server .env</mat-hint>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" class="danger-btn" [disabled]="f.invalid || resetting()">
          {{ resetting() ? 'Resetting…' : '♻️ Reset all' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ResetKeysDialog {
  private api = inject(ApiService);
  private router = inject(Router);
  private ref = inject<MatDialogRef<ResetKeysDialog, string>>(MatDialogRef);
  protected data = inject<ResetKeysData>(MAT_DIALOG_DATA);
  protected password = '';
  protected showPassword = signal(false);
  protected resetting = signal(false);
  protected error = signal('');

  async reset() {
    if (!this.password || this.resetting()) return;
    this.resetting.set(true);
    this.error.set('');
    try {
      const r = await this.api.resetSantaKeys(this.password);
      this.ref.close(`Reset done: cleared ${r.cleared} santaKey${r.cleared === 1 ? '' : 's'}. Everyone picks again on their next reveal.`);
    } catch (e) {
      this.password = '';
      dialogError(e, this.ref, this.router, this.error);
    } finally {
      this.resetting.set(false);
    }
  }
}
