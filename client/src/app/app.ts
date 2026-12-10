import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/toast.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (mock) {
      <div class="mock-banner" role="note">Mock data mode: nothing is saved to a server.</div>
    }
    <router-outlet />
    <div class="toast-host" aria-live="polite" aria-atomic="false">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast" [class.error]="t.kind === 'error'" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">{{ t.text }}</div>
      }
    </div>
  `,
  styles: `
    .mock-banner {
      background: var(--gold);
      color: var(--pine-900);
      text-align: center;
      font-size: 0.85rem;
      font-weight: 600;
      padding: 0.25rem;
    }
  `,
})
export class App {
  protected toasts = inject(ToastService);
  protected mock = environment.mock;
}
