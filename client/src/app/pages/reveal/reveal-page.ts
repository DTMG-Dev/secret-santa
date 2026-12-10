import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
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

@Component({
  selector: 'app-reveal-page',
  imports: [FormsModule, Santa, Holly],
  templateUrl: './reveal-page.html',
  styleUrl: './reveal-page.scss',
})
export class RevealPage {
  private api = inject(ApiService);
  private input = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  protected code = '';
  protected phase = signal<Phase>('idle');
  protected error = signal('');
  protected giftee = signal('');
  protected confetti = CONFETTI;

  async reveal() {
    const code = this.code.trim();
    if (!code || this.phase() === 'loading') return;
    this.error.set('');
    this.phase.set('loading');
    try {
      const { name } = await this.api.reveal(code);
      this.giftee.set(name);
      this.phase.set('opening');
      setTimeout(() => this.phase.set('revealed'), 750);
    } catch (e) {
      this.phase.set('idle');
      this.error.set(errorMessage(e));
      this.input()?.nativeElement.focus();
    }
  }

  reset() {
    this.code = '';
    this.giftee.set('');
    this.error.set('');
    this.phase.set('idle');
    setTimeout(() => this.input()?.nativeElement.focus());
  }
}
