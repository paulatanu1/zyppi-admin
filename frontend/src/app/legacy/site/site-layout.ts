import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { LegacyHead } from '../legacy-head';
import { environment } from '../../../environments/environment';

/**
 * Shell of the ported zyppi.in pages: the same header, footer, stylesheet,
 * fonts and Google Analytics tag as the Astro site. Links between these
 * pages are plain hrefs (full page loads), as before, so each page's
 * scripts start fresh.
 */
@Component({
  selector: 'z-legacy-site',
  imports: [RouterOutlet],
  templateUrl: './site-layout.html',
  preserveWhitespaces: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class LegacySiteLayout {
  private readonly page = inject(ActivatedRoute).snapshot.firstChild?.data ?? {};
  /** Which header link is marked as the current section. */
  protected readonly nav = () => (this.page['nav'] as string | undefined) ?? '';

  constructor() {
    const head = inject(LegacyHead);
    head.googleFonts('legacy-fonts', 'family=Sora:wght@500;600;700;800&family=Manrope:wght@500;600;700;800&family=Noto+Sans+Bengali:wght@500;600;700;800');
    head.stylesheet('legacy-site-css', '/legacy-site.css');
    // Same GA4 property as the store (the Firebase web app's); production builds only.
    if (!environment.useEmulators && environment.firebase.measurementId) head.gtag(environment.firebase.measurementId);
  }
}
