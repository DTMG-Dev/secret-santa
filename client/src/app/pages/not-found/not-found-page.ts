import { Component } from '@angular/core';

@Component({
  selector: 'app-not-found-page',
  template: `
    <main id="main" tabindex="-1" class="center">
      <div class="card">
        <h1>Page not found</h1>
        <p class="muted">If you're looking for your Secret Santa match, open the personal link the organizer sent you.</p>
      </div>
    </main>
  `,
  styles: `
    .center { min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem; }
    .card { max-width: 28rem; text-align: center; }
  `,
})
export class NotFoundPage {}
