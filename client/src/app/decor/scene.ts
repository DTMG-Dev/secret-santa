import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Deterministic pseudo-variety (decorative only; nothing security-related). */
const vary = (i: number, m: number, k: number) => (i * k) % m;

const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: vary(i, 100, 37) + (i % 3) * 0.3,
  y: vary(i, 55, 23),
  s: 1 + (i % 3),
  d: 2 + (i % 5),
  delay: -vary(i, 7, 3),
}));

const FLAKES = Array.from({ length: 30 }, (_, i) => ({
  left: vary(i, 100, 41),
  size: i % 4 === 0 ? 10 + (i % 3) * 4 : 3 + (i % 4) * 1.5,
  glyph: i % 4 === 0,
  duration: 10 + vary(i, 12, 7),
  delay: -vary(i, 22, 13),
  sway: 2.5 + (i % 4),
  opacity: 0.55 + (i % 5) * 0.09,
}));

/**
 * Fixed festive backdrop: night/day sky, moon, stars, Santa's sleigh,
 * snowy hills with pine trees, and falling snow. Purely decorative.
 */
@Component({
  selector: 'app-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="sky">
      @for (s of stars; track $index) {
        <i
          class="star"
          [style.left.%]="s.x"
          [style.top.%]="s.y"
          [style.width.px]="s.s"
          [style.height.px]="s.s"
          [style.animation-duration.s]="s.d"
          [style.animation-delay.s]="s.delay"
        ></i>
      }
      <div class="moon"></div>
    </div>

    <svg class="sleigh" viewBox="0 0 300 70" xmlns="http://www.w3.org/2000/svg">
      <g class="team" fill="currentColor" stroke="currentColor" stroke-linecap="round">
        <!-- reins -->
        <path d="M58 30 Q120 18 236 24" fill="none" stroke-width="1.4" />
        @for (x of [120, 178, 236]; track x) {
          <g [attr.transform]="'translate(' + x + ' 6)'">
            <ellipse cx="22" cy="24" rx="15" ry="7" stroke="none" />
            <path d="M33 21 L42 10" stroke-width="5" />
            <ellipse cx="45" cy="8" rx="6" ry="4" stroke="none" />
            <path d="M43 5 L40 -3 M41 1 L36 0 M46 4 L48 -4 M47 0 L52 -2" fill="none" stroke-width="1.6" />
            <path d="M12 28 L4 38 M17 29 L18 40 M28 29 L32 40 M33 27 L42 35" fill="none" stroke-width="2.6" />
            <path d="M8 21 L3 18" stroke-width="2.4" />
          </g>
        }
        <circle class="rudolph" cx="287" cy="15" r="2.6" stroke="none" />
        <!-- sleigh with Santa -->
        <circle cx="30" cy="12" r="6" stroke="none" />
        <path d="M24 9 L33 -2 L38 4 Z" stroke="none" />
        <path d="M6 22 L56 22 Q64 22 62 32 L58 44 L14 44 Q4 44 4 34 Z" stroke="none" />
        <path d="M0 52 Q4 58 14 58 L66 58 Q74 58 76 50" fill="none" stroke-width="3" />
        <path d="M18 44 L16 58 M52 44 L54 58" fill="none" stroke-width="2.4" />
      </g>
    </svg>

    <div class="snow">
      @for (f of flakes; track $index) {
        <span
          class="flake"
          [style.left.%]="f.left"
          [style.animation-duration.s]="f.duration"
          [style.animation-delay.s]="f.delay"
          [style.opacity]="f.opacity"
        >
          <i [class.glyph]="f.glyph" [style.font-size.px]="f.size" [style.width.px]="f.size" [style.height.px]="f.size"
             [style.animation-duration.s]="f.sway">{{ f.glyph ? '❄' : '' }}</i>
        </span>
      }
    </div>

    <svg class="land" viewBox="0 0 1440 220" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
      <path class="hill-back" d="M0 120 Q240 60 480 110 T960 100 T1440 90 V220 H0 Z" />
      <g class="trees">
        @for (t of trees; track $index) {
          <g [attr.transform]="'translate(' + t.x + ' ' + t.y + ') scale(' + t.s + ')'">
            <rect x="-4" y="0" width="8" height="12" class="trunk" />
            <path d="M0 -70 L22 -36 L12 -36 L30 -12 L18 -12 L36 10 L-36 10 L-18 -12 L-30 -12 L-12 -36 L-22 -36 Z" class="tree" />
            <path d="M0 -70 L10 -55 Q0 -50 -10 -55 Z M-12 -36 L12 -36 Q16 -31 6 -30 Q0 -33 -6 -30 Q-16 -31 -12 -36 Z" class="tree-snow" />
          </g>
        }
      </g>
      <path class="hill-front" d="M0 170 Q300 120 620 160 T1200 150 T1440 140 V220 H0 Z" />
    </svg>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      overflow: hidden;
      contain: strict;
    }
    .sky {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 55%, var(--sky-bottom) 100%);
      transition: background 0.4s ease;
    }
    .star {
      position: absolute;
      border-radius: 50%;
      background: #fff8dc;
      box-shadow: 0 0 6px #fff8dc;
      opacity: var(--star-opacity);
      will-change: opacity, transform;
      animation: twinkle ease-in-out infinite alternate;
    }
    @keyframes twinkle {
      from { opacity: calc(var(--star-opacity) * 0.25); transform: scale(0.7); }
      to { opacity: var(--star-opacity); transform: scale(1.15); }
    }
    .moon {
      position: absolute;
      top: 9%;
      right: 9%;
      width: clamp(54px, 8vw, 92px);
      aspect-ratio: 1;
      border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, #fffdf2, var(--moon) 70%);
      box-shadow: 0 0 40px 12px var(--moon-glow), 0 0 120px 40px var(--moon-glow);
      opacity: var(--moon-opacity);
    }
    .sleigh {
      position: absolute;
      top: 13%;
      left: 0;
      width: clamp(180px, 26vw, 320px);
      color: var(--sleigh);
      will-change: transform;
      animation: fly 34s linear infinite;
      animation-delay: 3s;
      transform: translateX(-120%);
    }
    .rudolph {
      fill: #ff3b3b;
      filter: drop-shadow(0 0 4px #ff3b3b);
    }
    @keyframes fly {
      0% { transform: translate(-120%, 30px) rotate(-6deg); }
      15% { transform: translate(20vw, 0) rotate(-3deg); }
      30% { transform: translate(55vw, 18px) rotate(-5deg); }
      45% { transform: translate(110vw, -20px) rotate(-8deg); }
      100% { transform: translate(110vw, -20px) rotate(-8deg); }
    }
    .snow {
      position: absolute;
      inset: 0;
    }
    .flake {
      position: absolute;
      top: -24px;
      will-change: transform;
      animation: fall linear infinite;
    }
    .flake i {
      display: block;
      border-radius: 50%;
      background: var(--snow);
      color: var(--snow);
      line-height: 1;
      font-style: normal;
      animation: sway ease-in-out infinite alternate;
    }
    .flake i.glyph {
      background: none;
      width: auto !important;
      height: auto !important;
    }
    @keyframes fall {
      to { transform: translateY(108vh); }
    }
    @keyframes sway {
      from { transform: translateX(-14px) rotate(0deg); }
      to { transform: translateX(14px) rotate(180deg); }
    }
    .land {
      position: absolute;
      left: 0;
      bottom: 0;
      width: 100%;
      height: clamp(120px, 22vh, 220px);
    }
    .hill-back { fill: var(--hill-back); }
    .hill-front { fill: var(--hill-front); }
    .tree { fill: var(--tree); }
    .tree-snow { fill: var(--hill-front); }
    .trunk { fill: #5b3a24; }
    @media (prefers-reduced-motion: reduce) {
      .snow, .sleigh { display: none; }
      .star { animation: none; }
    }
  `,
})
export class Scene {
  protected stars = STARS;
  protected flakes = FLAKES;
  protected trees = [
    { x: 70, y: 112, s: 1.1 },
    { x: 150, y: 104, s: 0.8 },
    { x: 360, y: 96, s: 0.7 },
    { x: 860, y: 104, s: 0.75 },
    { x: 1180, y: 96, s: 1.05 },
    { x: 1260, y: 100, s: 0.7 },
    { x: 1370, y: 94, s: 0.9 },
  ];
}
