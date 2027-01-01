import { ShellComponent } from '../layouts/workspace-nav.component';
import { inject } from '@angular/core';
import { safeReturnUrl } from '../core/return-url';
import { CanActivateFn, Router, RouterStateSnapshot, Routes } from '@angular/router';
import { catchError, map, of, timeout } from 'rxjs';
import { ApiService, apiError } from '../api';
import { ForgotPasswordPage, PreferencesPage, ResetPasswordPage } from '../features/auth/account-pages';
import { AuthPage, CampaignDetailPage, CampaignFormPage, DashboardPage, LandingPage, NotFoundPage, ProfilePage } from '../views';
import { InvitePage } from '../features/campaigns/invite.page';
import type { NarrativePage } from '../features/session/narrative.page';
import { WorldsPage, WorldDetailPage } from '../features/worlds/worlds.page';
import type { EncountersPage } from '../features/session/encounters.page';
import type { SystemEditorPage } from '../features/rpg-systems/systems.page';
import type { NpcsPage } from '../features/npcs/npcs.page';
import type { CharacterEditorPage } from '../features/characters/studio-pages';

const protectedRoute: CanActivateFn = (_route, state: RouterStateSnapshot) => {
  const api = inject(ApiService), router = inject(Router);
  const login = () => router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return api.ensure().pipe(map(ok => ok || login()), catchError(() => of(login())));
};
const guestRoute: CanActivateFn = route => {
  const api = inject(ApiService), router = inject(Router);
  // An unavailable session probe must never prevent the user from opening the sign-in form.
  // Cancel a slow probe before showing the form so an old response cannot overwrite a subsequent login.
  if (api.sessionCheckError()) return true;
  return api.ensure().pipe(timeout(5000), catchError(error => { api.sessionCheckError.set(apiError(error)); return of(false); }),
    map(ok => ok ? router.parseUrl(safeReturnUrl(route.queryParamMap.get('returnUrl'))) : true));
};

export const routes: Routes = [
  { path: '', component: LandingPage },
  { path: 'login', component: AuthPage, data: { mode: 'login' }, canActivate: [guestRoute] },
  { path: 'register', component: AuthPage, data: { mode: 'register' }, canActivate: [guestRoute] },
  { path: 'forgot-password', component: ForgotPasswordPage },
  { path: 'reset-password', component: ResetPasswordPage },
  { path: 'privacy', loadComponent: () => import('../features/legal/legal.page').then(m => m.LegalPage), data: { document: 'privacy' } },
  { path: 'terms', loadComponent: () => import('../features/legal/legal.page').then(m => m.LegalPage), data: { document: 'terms' } },
  { path: 'cookies', loadComponent: () => import('../features/legal/legal.page').then(m => m.LegalPage), data: { document: 'cookies' } },
  { path: 'error', loadComponent: () => import('../features/errors/error.page').then(m => m.ErrorPage) },
  { path: 'fichas-publicas/:id', loadComponent: () => import('../features/characters/character-management.component').then(m => m.PublicSheetPage) },
  { path: 'obs/:key', loadComponent: () => import('../features/characters/studio-pages').then(m => m.ObsOverlayPage) },
  { path: 'obs-camera/:campaignId/:characterId', loadComponent: () => import('../features/media/obs-camera.page').then(m => m.ObsCameraPage), canActivate: [protectedRoute] },
  { path: '', component: ShellComponent, canActivate: [protectedRoute], children: [
    ...['help','notifications','compendium'].map(path=>({path,loadComponent:()=>import('../features/search/library.page').then(m=>m.LibraryPage)})),
    ...['settings','members'].map(section=>({path:'campaigns/:id/'+section,component:CampaignDetailPage,data:{section},canDeactivate:[(component:CampaignDetailPage)=>component.canLeave()]})),
    { path: 'dashboard', component: DashboardPage },
    { path: 'search', loadComponent: () => import('../features/search/search.page').then(m => m.SearchPage) },
    { path: 'campaigns', component: DashboardPage },
    { path: 'campaigns/new', component: CampaignFormPage, canDeactivate: [(component: CampaignFormPage) => component.canLeave()] },
    { path: 'campaigns/:id', component: CampaignDetailPage, canDeactivate: [(component: CampaignDetailPage) => component.canLeave()] },
    { path: 'campaigns/:id/characters', loadComponent: () => import('../features/characters/studio-pages').then(m => m.CharactersPage) },
    { path: 'campaigns/:id/npcs', loadComponent:()=>import('../features/npcs/npcs.page').then(m=>m.NpcsPage), canDeactivate:[(component:NpcsPage)=>component.canLeave()] },
    ...(['sessions', 'documents', 'wiki', 'journal', 'timeline', 'quests'] as const).map(section => ({
      path: `campaigns/:id/${section}`, loadComponent: () => import('../features/session/narrative.page').then(m => m.NarrativePage), data: { section },
      canDeactivate: [(component: NarrativePage) => component.canLeave()]
    })),
    { path: 'campaigns/:id/encounters', loadComponent: () => import('../features/session/encounters.page').then(m => m.EncountersPage) },
    { path: 'campaigns/:id/screen', loadComponent: () => import('../features/session/encounters.page').then(m => m.EncountersPage), data: { screen: true }, canDeactivate: [(component: EncountersPage) => component.canLeave()] },
    { path: 'campaigns/:id/room', loadComponent: () => import('../features/media/media-room.page').then(m => m.MediaRoomPage) },
    { path: 'invites/:token', component: InvitePage },
    { path: 'characters', loadComponent: () => import('../features/characters/studio-pages').then(m => m.CharactersPage) },
    { path: 'characters/:id', loadComponent: () => import('../features/characters/studio-pages').then(m => m.CharacterEditorPage), canDeactivate: [(component: CharacterEditorPage) => component.canLeave()] },
    { path: 'worlds', component: WorldsPage },
    { path: 'worlds/:id', component: WorldDetailPage, canDeactivate: [(component: WorldDetailPage) => component.canLeave()] },
    { path: 'homebrews', loadComponent: () => import('../features/rpg-systems/homebrews.page').then(m => m.HomebrewsPage) },
    { path: 'homebrews/:id', loadComponent: () => import('../features/rpg-systems/homebrews.page').then(m => m.HomebrewDetailPage) },
    { path: 'systems', loadComponent: () => import('../features/rpg-systems/systems.page').then(m => m.SystemsPage) },
    { path: 'systems/:id', loadComponent: () => import('../features/rpg-systems/systems.page').then(m => m.SystemEditorPage), canDeactivate: [(component: SystemEditorPage) => component.canLeave()] },
    { path: 'profile', component: ProfilePage, canDeactivate: [(component: ProfilePage) => component.canLeave()] },
    { path: 'settings/privacidade', loadComponent: () => import('../features/auth/account-closure.page').then(m => m.AccountClosurePage) },
    { path: 'settings', component: PreferencesPage }
  ] },
  { path: '**', component: NotFoundPage }
];
