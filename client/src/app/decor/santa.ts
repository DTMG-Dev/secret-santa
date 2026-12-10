import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Friendly Santa illustration (inline SVG). `wave` animates his mitten. */
@Component({
  selector: 'app-santa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class.waving]': 'wave()', '[class.cheer]': 'cheer()' },
  template: `
    <svg viewBox="0 0 220 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="ss-face" cx="50%" cy="40%" r="60%">
          <stop offset="0" stop-color="#ffe0c7" />
          <stop offset="1" stop-color="#f3b994" />
        </radialGradient>
        <linearGradient id="ss-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e3263f" />
          <stop offset="1" stop-color="#a50f26" />
        </linearGradient>
      </defs>

      <!-- body -->
      <path d="M36 230 Q40 160 110 150 Q180 160 184 230 Z" fill="url(#ss-red)" />
      <rect x="100" y="156" width="20" height="74" fill="#fff" />
      <rect x="36" y="206" width="148" height="16" fill="#222" />
      <rect x="96" y="203" width="28" height="22" rx="3" fill="none" stroke="#f2c14e" stroke-width="5" />

      <!-- waving arm -->
      <g class="arm">
        <path d="M168 176 Q196 160 200 128" fill="none" stroke="url(#ss-red)" stroke-width="22" stroke-linecap="round" />
        <rect x="186" y="134" width="28" height="12" rx="6" fill="#fff" transform="rotate(-80 200 140)" />
        <ellipse cx="202" cy="114" rx="14" ry="16" fill="#1f6b45" />
        <ellipse cx="190" cy="112" rx="5" ry="8" fill="#1f6b45" transform="rotate(-30 190 112)" />
      </g>

      <!-- beard -->
      <g fill="#fff">
        <circle cx="70" cy="122" r="20" /><circle cx="150" cy="122" r="20" />
        <circle cx="80" cy="146" r="22" /><circle cx="140" cy="146" r="22" />
        <circle cx="110" cy="160" r="26" /><circle cx="94" cy="128" r="22" /><circle cx="126" cy="128" r="22" />
      </g>

      <!-- face -->
      <ellipse cx="110" cy="100" rx="40" ry="36" fill="url(#ss-face)" />
      <circle cx="86" cy="110" r="9" fill="#f2879a" opacity="0.6" />
      <circle cx="134" cy="110" r="9" fill="#f2879a" opacity="0.6" />
      <g class="eyes" fill="none" stroke="#3a2218" stroke-width="4.5" stroke-linecap="round">
        <path d="M88 96 q7 -8 14 0" />
        <path d="M118 96 q7 -8 14 0" />
      </g>
      <path d="M84 84 q10 -8 20 -2 M116 82 q10 -6 20 2" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" />
      <circle cx="110" cy="108" r="9" fill="#e8806b" />
      <circle cx="107" cy="105" r="3" fill="#fff" opacity="0.55" />
      <path class="mouth" d="M100 128 Q110 138 120 128 Z" fill="#9b2335" />
      <path d="M110 118 C98 110 80 114 72 126 C88 130 102 126 110 120 C118 126 132 130 148 126 C140 114 122 110 110 118 Z" fill="#fff" />

      <!-- hat -->
      <path d="M68 74 C70 36 100 14 132 16 C164 18 186 42 196 70 L182 78 C174 56 160 46 148 46 C156 56 158 66 156 74 Z" fill="url(#ss-red)" />
      <rect x="62" y="62" width="102" height="24" rx="12" fill="#fff" />
      <circle cx="192" cy="78" r="14" fill="#fff" />
    </svg>
  `,
  styles: `
    :host { display: block; }
    svg { display: block; width: 100%; height: auto; overflow: visible; filter: drop-shadow(0 8px 14px rgb(0 0 0 / 0.25)); }
    .arm { transform-origin: 170px 178px; }
    :host(.waving) .arm { animation: wave 2.4s ease-in-out infinite; }
    :host(.cheer) svg { animation: hop 0.6s ease-in-out 3; }
    @keyframes wave {
      0%, 60%, 100% { transform: rotate(0); }
      70% { transform: rotate(-14deg); }
      80% { transform: rotate(8deg); }
      90% { transform: rotate(-10deg); }
    }
    @keyframes hop {
      50% { transform: translateY(-10px); }
    }
  `,
})
export class Santa {
  readonly wave = input(true);
  readonly cheer = input(false);
}
