import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { ApiService, SantaUser } from '../../../core/api.service';
import { DIALOG_STYLES, dialogError } from './shared';

export interface SantaKeyData {
  user: SantaUser;
  users: SantaUser[];
}

/**
 * Change who someone gifts. Needs the separate SANTAKEY_PASSWORD from the
 * server .env. santaKey is unique, so people who already have a Secret Santa
 * are disabled; the server refuses them too and never changes anyone else.
 */
@Component({
  selector: 'app-santa-key-dialog',
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule],
  styles: DIALOG_STYLES,
  template: `
    <h2 mat-dialog-title>🔁 Change who {{ data.user.name }} gifts</h2>
    <form #f="ngForm" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="intro muted">
          Only {{ data.user.name }}'s santaKey changes. People who already have a Secret Santa can't be picked;
          nobody else's match is ever changed.
        </p>
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        <div class="stack">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>New giftee</mat-label>
            <mat-select name="choice" [(ngModel)]="choice">
              <mat-option value="">None (picks at random on next reveal)</mat-option>
              @for (o of options(); track o.id) {
                <mat-option [value]="o.id" [disabled]="!!o.heldBy">{{ o.name }}{{ o.heldBy ? ' · taken by ' + o.heldBy : '' }}</mat-option>
              }
            </mat-select>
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
            <mat-error>Password is required</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="f.invalid || saving() || unchanged()">
          {{ saving() ? 'Saving…' : 'Save change' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class SantaKeyDialog {
  private api = inject(ApiService);
  private router = inject(Router);
  private ref = inject<MatDialogRef<SantaKeyDialog, string>>(MatDialogRef);
  protected data = inject<SantaKeyData>(MAT_DIALOG_DATA);

  protected choice = this.data.user.santaKey ?? '';
  protected password = '';
  protected showPassword = signal(false);
  protected saving = signal(false);
  protected error = signal('');

  /** giftee id -> name of the person already gifting them (excluding this person). */
  private holder = new Map(
    this.data.users.filter((u) => u.santaKey && u.id !== this.data.user.id).map((u) => [u.santaKey!, u.name]),
  );
  protected options = computed(() =>
    this.data.users
      .filter((u) => u.id !== this.data.user.id)
      .map((u) => ({ id: u.id, name: u.name, heldBy: this.holder.get(u.id) ?? null })),
  );

  protected unchanged() {
    return (this.choice || null) === (this.data.user.santaKey ?? null);
  }

  async save() {
    if (!this.password || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const r = await this.api.changeSantaKey(this.data.user.id, this.choice || null, this.password);
      const name = this.data.user.name;
      this.ref.close(r.gifteeName ? `${name} now gifts ${r.gifteeName}.` : `${name}'s santaKey was cleared; they will pick at random on their next reveal.`);
    } catch (e) {
      this.password = '';
      dialogError(e, this.ref, this.router, this.error);
    } finally {
      this.saving.set(false);
    }
  }
}
