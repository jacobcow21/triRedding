import { Routes } from '@angular/router';

const title = (page: string) => `${page} | triRedding`;

/** Each page loads its own code on first visit. Route data and params arrive as inputs. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'triRedding',
    loadComponent: () => import('./pages/overview').then((m) => m.Overview),
  },
  ...(['swim', 'bike', 'run'] as const).map((sport) => ({
    path: sport,
    title: title(sport[0].toUpperCase() + sport.slice(1)),
    data: { sport },
    loadComponent: () => import('./pages/endurance').then((m) => m.Endurance),
  })),
  {
    path: 'strength',
    title: title('Strength'),
    loadComponent: () => import('./pages/strength').then((m) => m.Strength),
  },
  {
    path: 'movement',
    title: title('Movement'),
    loadComponent: () => import('./pages/movement').then((m) => m.MovementPage),
  },
  {
    path: 'movement/:id',
    title: title('Movement'),
    loadComponent: () => import('./pages/movement').then((m) => m.MovementPage),
  },
  {
    path: 'nutrition',
    title: title('Nutrition'),
    loadComponent: () => import('./pages/nutrition').then((m) => m.Nutrition),
  },
  {
    path: 'log',
    title: title('Log a session'),
    loadComponent: () => import('./pages/log-session').then((m) => m.LogSession),
  },
  { path: '**', redirectTo: '' },
];
