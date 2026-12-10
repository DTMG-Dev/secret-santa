import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Santa } from '../../decor/santa';

@Component({
  selector: 'app-login-page',
  imports: [FormsModule, Santa, RouterLink],
  template: `
    <section class="center">
      <form class="card" (ngSubmit)="submit()" novalidate>
        <app-santa class="santa" />
        <h1>Santa's workshop</h1>
        <p class="sub muted">Elves only! Sign in to manage the nice list.</p>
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
        <a routerLink="/" class="back">← Back to home</a>
      </form>
    </section>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: clamp(1.5rem, 6vw, 4rem) 1rem 4rem; }
    .card { width: min(100%, 25rem); }
    h1 { text-align: center; margin-bottom: 0.2rem; }
    .sub { text-align: center; margin: 0 0 1.25rem; }
    .santa { width: 7.5rem; margin: -0.25rem auto 0.5rem; }
    .wide { width: 100%; margin-top: 0.5rem; min-height: 3rem; }
    .back {
      display: block;
      width: fit-content;
      margin: 1rem auto 0;
      padding: 0.25rem 0.5rem;
      color: var(--primary);
      font-weight: 700;
      text-decoration: none;
      border-radius: 6px;
    }
    .back:hover { text-decoration: underline; }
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
