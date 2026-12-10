import { Routes } from '@angular/router';
import { adminGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 's/:token',
    title: 'Your Secret Santa match',
    loadComponent: () => import('./pages/participant/participant-page').then((m) => m.ParticipantPage),
  },
  {
    path: 'admin/login',
    title: 'Organizer sign-in · Secret Santa',
    loadComponent: () => import('./pages/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'admin',
    title: 'Organizer dashboard · Secret Santa',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/admin/admin-page').then((m) => m.AdminPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'admin' },
  {
    path: '**',
    title: 'Not found · Secret Santa',
    loadComponent: () => import('./pages/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
