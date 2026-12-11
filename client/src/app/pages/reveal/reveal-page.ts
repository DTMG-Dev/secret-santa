import { Component, ElementRef, OnDestroy, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage, SantaClue } from '../../core/api.service';
import { Santa } from '../../decor/santa';
import { Holly } from '../../decor/holly';

type Phase = 'idle' | 'loading' | 'opening' | 'revealed';

const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  x: ((i * 47) % 240) - 120,
  y: -50 - ((i * 29) % 110),
  r: (i * 73) % 360,
  color: ['#c8102e', '#f2c14e', '#1f7a4d', '#ffffff', '#5ec8ff'][i % 5],
  star: i % 3 === 0,
  delay: (i % 7) * 35,
}));

const ORBIT = Array.from({ length: 8 }, (_, i) => ({ angle: i * 45, delay: i * 120 }));
/** Sparkles that keep drifting up out of the opened box. */
const RISE = [
  { dx: -34, delay: 0, size: 0.9 },
  { dx: 18, delay: 450, size: 1.15 },
  { dx: -8, delay: 900, size: 0.8 },
  { dx: 38, delay: 1350, size: 1 },
  { dx: -24, delay: 1800, size: 1.2 },
  { dx: 6, delay: 2250, size: 0.85 },
];

const LOADING_LINES = [
  'Santa is checking his list…',
  'The elves are wrapping your surprise…',
  'Untying the golden ribbon…',
  'Almost there… 🎁',
];

/** Suspense before the lid pops: longer when opened from a personal link. */
const MIN_SUSPENSE_MS = { link: 2600, manual: 1200 };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Component({
  selector: 'app-reveal-page',
  imports: [FormsModule, Santa, Holly, RouterLink],
  templateUrl: './reveal-page.html',
  styleUrl: './reveal-page.scss',
})
export class RevealPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private codeField = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  /** Secret code from the personal link (/reveal/:code); empty on the home page. */
  readonly code = input<string>('');
  protected fromLink = computed(() => !!this.code());

  protected entered = '';
  protected phase = signal<Phase>('idle');
  protected error = signal('');
  protected giftee = signal('');
  protected clue = signal<SantaClue | null>(null);
  /** First name of the person whose code or link this is. */
  protected you = signal<string | null>(null);
  protected line = signal(LOADING_LINES[0]);
  protected confetti = CONFETTI;
  protected orbit = ORBIT;
  protected rise = RISE;
  private lineTimer?: ReturnType<typeof setInterval>;

  ngOnInit() {
    if (this.fromLink()) {
      this.entered = this.code();
      void this.reveal();
    }
  }

  ngOnDestroy() {
    clearInterval(this.lineTimer);
  }

  async reveal() {
    const code = this.entered.trim();
    if (!code || this.phase() === 'loading') return;
    this.error.set('');
    this.phase.set('loading');
    this.startLines();
    const suspense = wait(this.fromLink() ? MIN_SUSPENSE_MS.link : MIN_SUSPENSE_MS.manual);
    try {
      const [{ you, name, clue }] = await Promise.all([this.api.reveal(code), suspense]);
      this.you.set(you ?? null);
      this.giftee.set(name);
      this.clue.set(clue ?? null);
      this.phase.set('opening');
      setTimeout(() => this.phase.set('revealed'), 800);
    } catch (e) {
      await suspense;
      this.phase.set('idle');
      this.error.set(errorMessage(e));
      if (!this.fromLink()) this.codeField()?.nativeElement.focus();
    } finally {
      clearInterval(this.lineTimer);
    }
  }

  /** Back to the home page, where a code can be typed in. */
  async done() {
    if (this.fromLink()) {
      await this.router.navigateByUrl('/');
      return;
    }
    this.entered = '';
    this.giftee.set('');
    this.clue.set(null);
    this.you.set(null);
    this.error.set('');
    this.phase.set('idle');
    setTimeout(() => this.codeField()?.nativeElement.focus());
  }

  private startLines() {
    let i = 0;
    this.line.set(LOADING_LINES[0]);
    clearInterval(this.lineTimer);
    this.lineTimer = setInterval(() => {
      i = Math.min(i + 1, LOADING_LINES.length - 1);
      this.line.set(LOADING_LINES[i]);
    }, 700);
  }
}
