import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiService } from './api.service';

/** UI convenience only: the admin API is protected server-side as well. */
export const adminGuard: CanActivateFn = async () => {
  const api = inject(ApiService);
  const router = inject(Router);
  try {
    await api.me();
    return true;
  } catch {
    return router.createUrlTree(['/login']);
  }
};
