import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ThemeService } from './core/theme.service';

/** Fixed, varied flake parameters (decorative only). */
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 3 + (i % 4) * 1.5,
  duration: 9 + ((i * 7) % 11),
  delay: -((i * 13) % 20),
  drift: ((i % 5) - 2) * 25,
}));

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="snow" aria-hidden="true">
      @for (f of flakes; track $index) {
        <span
          [style.left.%]="f.left"
          [style.--s]="f.size + 'px'"
          [style.--d]="f.duration + 's'"
          [style.--delay]="f.delay + 's'"
          [style.--drift]="f.drift + 'px'"
        ></span>
      }
    </div>

    <header class="topbar">
      <a routerLink="/" class="brand"><span aria-hidden="true">🎁</span> Secret Santa</a>
      <div class="actions">
        <button
          type="button"
          class="btn ghost icon"
          (click)="theme.toggle()"
          [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
          [attr.title]="theme.theme() === 'dark' ? 'Light theme' : 'Dark theme'"
        >
          <span aria-hidden="true">{{ theme.theme() === 'dark' ? '☀️' : '🌙' }}</span>
        </button>
        <a routerLink="/admin" class="btn primary small">Admin</a>
      </div>
    </header>

    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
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
      gap: 1rem;
      padding: 0.7rem clamp(1rem, 4vw, 2rem);
      background: var(--header-bg);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid color-mix(in srgb, var(--gold) 35%, transparent);
    }
    .brand {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(1.1rem, 3vw, 1.4rem);
      font-weight: 700;
      color: var(--text);
      text-decoration: none;
      white-space: nowrap;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .icon {
      width: 2.4rem;
      min-height: 2.4rem;
      padding: 0;
      font-size: 1.1rem;
    }
    main {
      position: relative;
      z-index: 1;
      flex: 1;
      outline: none;
    }
  `,
})
export class App {
  protected theme = inject(ThemeService);
  protected flakes = FLAKES;
}
