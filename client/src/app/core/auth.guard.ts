import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiService } from './api.service';

/** Only lets signed-in admins through; otherwise redirects to the login page. */
export const adminGuard: CanActivateFn = async () => {
  const api = inject(ApiService);
  const router = inject(Router);
  try {
    await api.me();
    return true;
  } catch {
    return router.createUrlTree(['/admin/login']);
  }
};
