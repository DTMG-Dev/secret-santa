import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { ApiService, SantaUser } from '../../../core/api.service';
import { DIALOG_STYLES, dialogError } from './shared';

export interface DeleteUserData {
  user: SantaUser;
  /** Whoever is buying for this person. Deleting is blocked while set. */
  gifterName: string | null;
}

/** Warning before deleting a person. Closes with a success message. */
@Component({
  selector: 'app-delete-user-dialog',
  imports: [MatDialogModule, MatButtonModule],
  styles: DIALOG_STYLES,
  template: `
    <h2 mat-dialog-title>{{ data.gifterName ? "Can't delete " + data.user.name + " yet" : "Delete " + data.user.name + "?" }}</h2>
    <mat-dialog-content>
      @if (error()) {
        <div class="alert error" role="alert">{{ error() }}</div>
      }
      @if (data.gifterName) {
        <p class="intro">
          🔒 <strong>{{ data.gifterName }}</strong> is buying a gift for {{ data.user.name }}, so they can't be deleted
          yet. Change {{ data.gifterName }}'s giftee first, then come back.
        </p>
      } @else {
        <div class="warn-box" role="alert">
          <span class="ico" aria-hidden="true">⚠️</span>
          <p>
            This removes <strong>{{ data.user.name }}</strong> ({{ data.user.email }}) from the list.
            Their secret code and personal link will stop working. <strong>This cannot be undone.</strong>
          </p>
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close cdkFocusInitial>{{ data.gifterName ? 'OK' : 'Keep them' }}</button>
      @if (!data.gifterName) {
      <button mat-flat-button type="button" class="danger-btn" (click)="confirm()" [disabled]="deleting()">
        {{ deleting() ? 'Deleting…' : '🗑 Delete' }}
      </button>
      }
    </mat-dialog-actions>
  `,
})
export class DeleteUserDialog {
  private api = inject(ApiService);
  private router = inject(Router);
  private ref = inject<MatDialogRef<DeleteUserDialog, string>>(MatDialogRef);
  protected data = inject<DeleteUserData>(MAT_DIALOG_DATA);
  protected deleting = signal(false);
  protected error = signal('');

  async confirm() {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteUser(this.data.user.id);
      this.ref.close(`Deleted ${this.data.user.name}.`);
    } catch (e) {
      dialogError(e, this.ref, this.router, this.error);
    } finally {
      this.deleting.set(false);
    }
  }
}
