import { HashLocationStrategy, LocationStrategy, PlatformLocation } from '@angular/common';
import { ApplicationConfig, inject, Injectable, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

/**
 * Hash routing that keeps the document path and search in every URL it writes. `?scenario=` lives in the
 * search; plain hash URLs resolve against `<base href="/">` and would silently drop it.
 */
@Injectable()
export class ScenarioHashLocation extends HashLocationStrategy {
  private readonly platform = inject(PlatformLocation);
  override prepareExternalUrl(internal: string): string {
    return this.platform.pathname + this.platform.search + super.prepareExternalUrl(internal);
  }
}

export const deckRouting = [
  provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
  { provide: LocationStrategy, useClass: ScenarioHashLocation },
];

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), ...deckRouting],
};
