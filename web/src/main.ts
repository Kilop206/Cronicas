import { ActivatedRouteSnapshot, BaseRouteReuseStrategy, RouteReuseStrategy } from '@angular/router';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { requestLifecycleInterceptor } from './app/core/api/request-lifecycle.interceptor';
import { AppComponent } from './app/app.component';
import { routes } from './app/routing/routes';

// Discard page-local drafts and subscriptions after the guard approves a change of entity.
class EntityRouteReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(next: ActivatedRouteSnapshot, previous: ActivatedRouteSnapshot) {
    return super.shouldReuseRoute(next, previous) && next.paramMap.get('id') === previous.paramMap.get('id');
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: EntityRouteReuseStrategy },
    provideHttpClient(withInterceptors([requestLifecycleInterceptor])),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
    ),
  ],
}).catch(console.error);
