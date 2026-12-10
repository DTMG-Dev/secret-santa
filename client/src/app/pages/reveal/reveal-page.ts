import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';

type Phase = 'idle' | 'loading' | 'opening' | 'revealed';

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  x: ((i * 47) % 200) - 100,
  y: -60 - ((i * 29) % 90),
  r: (i * 73) % 360,
  color: ['#c0213f', '#e0b84f', '#1d6a4f', '#ffffff'][i % 4],
  delay: (i % 6) * 40,
}));

@Component({
  selector: 'app-reveal-page',
  imports: [FormsModule],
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
