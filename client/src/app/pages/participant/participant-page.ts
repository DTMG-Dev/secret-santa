import { Component, ElementRef, computed, inject, input, signal, viewChild, OnInit } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { ParticipantView } from '../../core/models';
import { formatDate } from '../../core/dates';

type Phase = 'loading' | 'invalid' | 'pending' | 'wrapped' | 'unwrapping' | 'revealed' | 'error';

@Component({
  selector: 'app-participant-page',
  templateUrl: './participant-page.html',
  styleUrl: './participant-page.scss',
})
export class ParticipantPage implements OnInit {
  /** Bound from the route parameter :token. */
  readonly token = input.required<string>();

  private api = inject(ApiService);
  protected phase = signal<Phase>('loading');
  protected view = signal<ParticipantView | null>(null);
  protected event = computed(() => this.view()?.event ?? null);
  protected date = computed(() => formatDate(this.event()?.exchangeDate));
  private heading = viewChild<ElementRef<HTMLElement>>('resultHeading');

  async ngOnInit() {
    try {
      const v = await this.api.participantView(this.token());
      this.view.set(v);
      this.phase.set(v.status === 'invalid' ? 'invalid' : v.status === 'pending' ? 'pending' : 'wrapped');
    } catch {
      this.phase.set('error');
    }
  }

  async unwrap() {
    if (this.phase() !== 'wrapped') return;
    this.phase.set('unwrapping');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      const [v] = await Promise.all([
        this.api.participantReveal(this.token()),
        new Promise((r) => setTimeout(r, reduced ? 0 : 900)),
      ]);
      this.view.set(v);
      this.phase.set(v.status === 'ready' && v.receiverName ? 'revealed' : v.status === 'invalid' ? 'invalid' : 'pending');
      // Move focus to the result so screen readers announce it.
      setTimeout(() => this.heading()?.nativeElement.focus());
    } catch {
      this.phase.set('error');
    }
  }
}
