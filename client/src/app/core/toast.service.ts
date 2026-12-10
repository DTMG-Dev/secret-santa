import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  show(text: string, kind: Toast['kind'] = 'info', ms = 3500) {
    const id = ++this.seq;
    this.toasts.update((t) => [...t, { id, text, kind }].slice(-3));
    setTimeout(() => this.toasts.update((t) => t.filter((x) => x.id !== id)), ms);
  }
  error(text: string) {
    this.show(text, 'error', 6000);
  }
}
