import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
const KEY = 'ss-theme';

/** Dark/light theme, remembered in localStorage (initial value set by public/theme-init.js). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

  toggle() {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    document.documentElement.setAttribute('data-theme', next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0b2b20' : '#f7efe2');
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: theme just won't persist */
    }
  }
}
