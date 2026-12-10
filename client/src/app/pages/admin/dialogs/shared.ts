import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { errorMessage } from '../../../core/api.service';

/** Show an API error inside a dialog; on 401 close it and go to the login page. */
export function dialogError(e: unknown, ref: MatDialogRef<unknown>, router: Router, error: WritableSignal<string>) {
  if (e instanceof HttpErrorResponse && e.status === 401) {
    ref.close();
    void router.navigateByUrl('/login');
    return;
  }
  error.set(errorMessage(e));
}

export const DIALOG_STYLES = `
  .alert { margin-bottom: 1rem; }
  .muted { color: var(--muted); }
  .intro { margin: 0 0 1.1rem; line-height: 1.5; }
  .stack { display: grid; gap: 0.35rem; padding-top: 0.35rem; }
  .danger-btn {
    --mat-button-filled-container-color: var(--mat-sys-error);
    --mat-button-filled-label-text-color: var(--mat-sys-on-error);
  }
  .warn-box {
    display: flex; gap: 0.7rem; padding: 0.8rem 0.95rem; border-radius: 12px;
    background: rgb(179 38 30 / 0.08); color: #8c1d18; line-height: 1.45; margin-bottom: 0.75rem;
  }
  .warn-box .ico { font-size: 1.4rem; line-height: 1; }
  .warn-box p { margin: 0; }
  .eye-btn { border: 0; background: none; cursor: pointer; font-size: 1.15rem; padding: 0 0.6rem; }
`;
