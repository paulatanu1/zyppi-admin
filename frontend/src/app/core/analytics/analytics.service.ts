import { DOCUMENT, inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { buildEvent, StoreEvent } from './analytics.events';

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** How long after start-up gtag.js is fetched (it never delays the first paint). */
const LOAD_DELAY_MS = 2500;

/**
 * Google Analytics 4 for the store, in the Firebase web app's property
 * (G-GZF8PTXNZD, linked to Firebase). Events from the tracker's list, typed
 * in analytics.events.ts; each carries service_zone_id. No personal data
 * (no email, phone, address or coordinates) is ever sent.
 *
 * Only the production build reports. Dev and emulator builds log events to
 * the console instead. gtag.js is loaded a moment after the page is up;
 * events sent before that wait in dataLayer.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly id = environment.firebase.measurementId;
  readonly enabled = this.browser && !!this.id && !environment.useEmulators;
  private started = false;

  /** Page views on every in-app navigation (automatic page views are off). */
  start(router: Router): void {
    if (!this.browser || this.started) return;
    this.started = true;
    if (this.enabled) {
      const w = this.doc.defaultView!;
      w.dataLayer = w.dataLayer ?? [];
      w.gtag = w.gtag ?? function gtag() {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
      };
      w.gtag('js', new Date());
      w.gtag('config', this.id, { send_page_view: false });
      setTimeout(() => this.loadScript(), LOAD_DELAY_MS);
    }
    router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe(() => {
      // After the page has set its title.
      setTimeout(() => this.raw('page_view', { page_location: this.doc.location.href, page_title: this.doc.title }), 0);
    });
  }

  /** The shopper's service area, kept current by LocationStore (null = none). */
  private zoneId: string | null = null;
  setZone(zoneId: string | null): void {
    this.zoneId = zoneId;
  }

  /** One of the tracker's events, tagged with the current service area. */
  track(event: StoreEvent): void {
    const { name, params } = buildEvent(event, this.zoneId);
    this.raw(name, params);
  }

  private raw(name: string, params: Record<string, unknown>): void {
    if (!this.browser) return;
    if (!this.enabled) {
      if (!environment.production) console.debug('[analytics]', name, params);
      return;
    }
    this.doc.defaultView?.gtag?.('event', name, params);
  }

  private loadScript(): void {
    if (this.doc.getElementById('gtag-src')) return;
    const s = this.doc.createElement('script');
    s.id = 'gtag-src';
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${this.id}`;
    this.doc.head.appendChild(s);
  }
}
