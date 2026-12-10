import { ChangeDetectionStrategy, Component } from '@angular/core';

/** A string of twinkling Christmas lights hanging under the header. */
@Component({
  selector: 'app-lights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @for (b of bulbs; track $index) {
      <i [class]="'c' + (b % 5)" [style.animation-delay.ms]="(b % 3) * 450"></i>
    }
  `,
  styles: `
    :host {
      position: absolute;
      left: 0;
      right: 0;
      bottom: -22px;
      height: 30px;
      display: flex;
      pointer-events: none;
      overflow: hidden;
      /* sagging wire, repeated every 64px */
      background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='22'%3E%3Cpath d='M0 2 Q32 14 64 2' fill='none' stroke='%23233a2f' stroke-width='2'/%3E%3C/svg%3E") repeat-x;
    }
    i {
      position: relative;
      top: 7px;
      flex: none;
      margin: 0 27.5px;
      width: 9px;
      height: 13px;
      border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
      background: var(--bulb);
      box-shadow: 0 2px 10px 2px var(--bulb);
      animation: glow 1.4s ease-in-out infinite alternate;
    }
    i::before {
      content: '';
      position: absolute;
      top: -4px;
      left: 2px;
      width: 5px;
      height: 5px;
      border-radius: 1px;
      background: #3b4a42;
    }
    .c0 { --bulb: #ff4d5e; }
    .c1 { --bulb: #ffd24d; }
    .c2 { --bulb: #4dd98a; }
    .c3 { --bulb: #5ec8ff; }
    .c4 { --bulb: #ff8ad1; }
    @keyframes glow {
      from { opacity: 0.45; box-shadow: 0 2px 4px 0 var(--bulb); }
      to { opacity: 1; box-shadow: 0 2px 14px 3px var(--bulb); }
    }
    @media (prefers-reduced-motion: reduce) {
      i { animation: none; opacity: 1; }
    }
  `,
})
export class Lights {
  protected bulbs = Array.from({ length: 40 }, (_, i) => i);
}
