import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ThemeService } from './core/theme.service';
import { Scene } from './decor/scene';
import { Lights } from './decor/lights';

/** Whole days until the next 25 December (0 on Christmas Day). */
function daysUntilChristmas(now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let xmas = new Date(now.getFullYear(), 11, 25);
  if (today > xmas) xmas = new Date(now.getFullYear() + 1, 11, 25);
  return Math.round((xmas.getTime() - today.getTime()) / 86_400_000);
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Scene, Lights],
  template: `
    <app-scene />

    <header class="topbar">
      <a routerLink="/" class="brand" aria-label="Secret Santa home">
        <svg class="hat" viewBox="0 0 64 56" aria-hidden="true">
          <path d="M8 44 C10 20 28 4 44 6 C56 8 60 22 62 34 L54 36 C52 26 48 20 42 20 C46 28 46 38 44 44 Z" fill="#e3263f" />
          <rect x="4" y="38" width="46" height="14" rx="7" fill="#fff" />
          <circle cx="58" cy="38" r="6" fill="#fff" />
        </svg>
        <span class="title">Secret <em>Santa</em></span>
      </a>

      <div class="actions">
        <span class="countdown" [attr.title]="countdownTitle">
          @if (days === 0) {
            🎄 Merry Christmas!
          } @else {
            <strong>{{ days }}</strong>&nbsp;{{ days === 1 ? 'sleep' : 'sleeps' }} to Christmas
          }
        </span>
        <button
          type="button"
          class="btn ghost icon"
          (click)="theme.toggle()"
          [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
          [attr.title]="theme.theme() === 'dark' ? 'Christmas morning (light)' : 'Christmas night (dark)'"
        >
          <span aria-hidden="true">{{ theme.theme() === 'dark' ? '☀️' : '🌙' }}</span>
        </button>
        <a routerLink="/admin" class="btn gold small">🎅 Admin</a>
      </div>
      <app-lights />
    </header>

    <main id="main" tabindex="-1">
      <router-outlet />
    </main>

    <footer>Made with ❤️ at the North Pole</footer>
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.65rem clamp(0.9rem, 4vw, 2rem);
      background: var(--header-bg);
      backdrop-filter: blur(10px);
      color: var(--header-text);
      box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      color: var(--header-text);
      text-decoration: none;
      white-space: nowrap;
    }
    .hat {
      width: 2.1rem;
      height: auto;
      rotate: -12deg;
      filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.3));
      transition: rotate 0.3s ease;
    }
    .brand:hover .hat {
      rotate: 6deg;
    }
    .title {
      font-family: var(--font-display);
      font-size: clamp(1.15rem, 3.4vw, 1.5rem);
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .title em {
      font-family: var(--font-script);
      font-style: normal;
      color: var(--gold);
      text-shadow: 0 1px 0 rgb(0 0 0 / 0.3);
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .countdown {
      font-size: 0.85rem;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.12);
      border: 1px dashed rgb(255 255 255 / 0.4);
      white-space: nowrap;
    }
    .countdown strong {
      color: var(--gold);
      font-size: 1rem;
    }
    .icon {
      width: 2.5rem;
      min-height: 2.5rem;
      padding: 0;
      font-size: 1.1rem;
    }
    main {
      position: relative;
      z-index: 1;
      flex: 1;
      outline: none;
      padding-top: 0.5rem;
    }
    footer {
      position: relative;
      z-index: 1;
      text-align: center;
      font-size: 0.85rem;
      color: #2d4a63;
      padding: 1.5rem 1rem 1rem;
      font-weight: 600;
    }
    @media (max-width: 640px) {
      .countdown { display: none; }
    }
  `,
})
export class App {
  protected theme = inject(ThemeService);
  protected days = daysUntilChristmas();
  protected countdownTitle = 'Days until 25 December';
}
