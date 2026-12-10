import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, describeError } from '../../core/api.service';
import { mockLoginHint } from '../../core/mock';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule],
  template: `
    <main id="main" tabindex="-1" class="center">
      <form class="card" (ngSubmit)="submit()" #f="ngForm" novalidate>
        <div class="emoji" aria-hidden="true">🎅</div>
        <h1>Organizer sign-in</h1>
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        @if (hint) {
          <div class="alert">{{ hint }}</div>
        }
        <div class="field">
          <label for="username">Username</label>
          <input id="username" name="username" type="text" autocomplete="username" required [(ngModel)]="username" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required [(ngModel)]="password" />
        </div>
        <button class="btn primary wide" type="submit" [disabled]="busy() || !username || !password">
          {{ busy() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </main>
  `,
  styles: `
    .center { min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem; outline: none; }
    .card { width: min(100%, 24rem); }
    h1 { text-align: center; }
    .emoji { font-size: 2.6rem; text-align: center; }
    .wide { width: 100%; margin-top: 0.5rem; }
  `,
})
export class LoginPage {
  private api = inject(ApiService);
  private router = inject(Router);
  protected hint = mockLoginHint;
  protected username = '';
  protected password = '';
  protected busy = signal(false);
  protected error = signal('');

  async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.login(this.username.trim(), this.password);
      this.password = '';
      await this.router.navigateByUrl('/admin');
    } catch (e) {
      this.error.set(describeError(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
