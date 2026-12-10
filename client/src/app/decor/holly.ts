import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Small holly sprig for headings and card corners. */
@Component({
  selector: 'app-holly',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 64 40" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 22 C24 8 10 4 2 10 C8 12 6 18 12 20 C10 24 16 28 20 26 C22 30 28 30 32 22 Z" fill="#1f7a4d" />
      <path d="M32 22 C40 8 54 4 62 10 C56 12 58 18 52 20 C54 24 48 28 44 26 C42 30 36 30 32 22 Z" fill="#17603c" />
      <path d="M32 22 C24 16 14 12 6 11 M32 22 C40 16 50 12 58 11" fill="none" stroke="#0f4a2d" stroke-width="1.2" />
      <circle cx="27" cy="25" r="5" fill="#d1203d" />
      <circle cx="37" cy="25" r="5" fill="#d1203d" />
      <circle cx="32" cy="30" r="5" fill="#b3182f" />
      <circle cx="25.5" cy="23.5" r="1.4" fill="#fff" opacity="0.7" />
      <circle cx="35.5" cy="23.5" r="1.4" fill="#fff" opacity="0.7" />
    </svg>
  `,
  styles: `
    :host { display: inline-block; width: 2.2em; vertical-align: middle; }
    svg { display: block; width: 100%; height: auto; }
  `,
})
export class Holly {}
