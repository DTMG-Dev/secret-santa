import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { ApiService } from '../../../core/api.service';
import { DIALOG_STYLES, dialogError } from './shared';

export const DELETE_ALL_PHRASE = 'DELETE ALL';

export interface DeleteAllData {
  total: number;
}

/** Delete every person. Needs the santaKey password and the typed phrase. */
@Component({
  selector: 'app-delete-all-dialog',
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  styles: DIALOG_STYLES,
  template: `
    <h2 mat-dialog-title>🗑 Delete all {{ data.total }} people?</h2>
    <form #f="ngForm" (ngSubmit)="confirm()" novalidate>
      <mat-dialog-content>
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        <div class="warn-box" role="alert">
          <span class="ico" aria-hidden="true">⚠️</span>
          <p>
            This permanently removes <strong>everyone on the list</strong>, with their secret codes, personal links
            and santaKeys. Links you already shared will stop working. <strong>This cannot be undone.</strong>
          </p>
        </div>
        <div class="stack">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Type {{ phrase }} to confirm</mat-label>
            <input matInput name="typed" [(ngModel)]="typed" required autocomplete="off" cdkFocusInitial />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>santaKey password</mat-label>
            <input
              matInput
              [type]="showPassword() ? 'text' : 'password'"
              name="password"
              [(ngModel)]="password"
              required
              autocomplete="off"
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
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Keep everyone</button>
        <button
          mat-flat-button
          type="submit"
          class="danger-btn"
          [disabled]="typed !== phrase || !password || deleting()"
        >
          {{ deleting() ? 'Deleting…' : '🗑 Delete all' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class DeleteAllDialog {
  private api = inject(ApiService);
  private router = inject(Router);
  private ref = inject<MatDialogRef<DeleteAllDialog, string>>(MatDialogRef);
  protected data = inject<DeleteAllData>(MAT_DIALOG_DATA);
  protected phrase = DELETE_ALL_PHRASE;
  protected typed = '';
  protected password = '';
  protected showPassword = signal(false);
  protected deleting = signal(false);
  protected error = signal('');

  async confirm() {
    if (this.typed !== this.phrase || !this.password || this.deleting()) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      const r = await this.api.deleteAllUsers(this.password, this.typed);
      this.ref.close(`Deleted all ${r.deleted} ${r.deleted === 1 ? 'person' : 'people'}. The list is empty.`);
    } catch (e) {
      this.password = '';
      dialogError(e, this.ref, this.router, this.error);
    } finally {
      this.deleting.set(false);
    }
  }
}
