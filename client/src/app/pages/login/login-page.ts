import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule],
  template: `
    <section class="center">
      <form class="card" (ngSubmit)="submit()" novalidate>
        <div class="emoji" aria-hidden="true">🎅</div>
        <h1>Admin sign-in</h1>
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        <div class="field">
          <label for="username">Username</label>
          <input id="username" name="username" type="text" autocomplete="username" required [(ngModel)]="username" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required [(ngModel)]="password" />
        </div>
        <button class="btn primary wide" type="submit" [disabled]="busy() || !username.trim() || !password">
          {{ busy() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </section>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: clamp(1.5rem, 6vw, 4rem) 1rem; }
    .card { width: min(100%, 24rem); }
    h1 { text-align: center; }
    .emoji { font-size: 2.6rem; text-align: center; }
    .wide { width: 100%; margin-top: 0.5rem; }
  `,
})
export class LoginPage {
  private api = inject(ApiService);
  private router = inject(Router);
  protected username = '';
  protected password = '';
  protected busy = signal(false);
  protected error = signal('');

  async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.login(this.username.trim(), this.password);
      this.password = '';
      await this.router.navigateByUrl('/admin');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
