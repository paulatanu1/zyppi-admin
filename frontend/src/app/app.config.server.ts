import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SEO_SNAPSHOT } from './core/seo/seo.models';
import { loadSeoSnapshot } from './core/seo/seo-snapshot.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // Build-time catalog for prerendered product and category pages.
    { provide: SEO_SNAPSHOT, useFactory: loadSeoSnapshot },
  ]
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
