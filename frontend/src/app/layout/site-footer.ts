import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZyppiLogo } from '../shared/zyppi-logo';

/**
 * Store footer. Links to the ported zyppi.in pages are plain hrefs (full
 * page load), so those pages start with their own head, CSS and scripts.
 * Only the customer app is on Google Play; the seller and delivery apps are
 * APK downloads explained on the partner pages.
 */
@Component({
  selector: 'z-site-footer',
  imports: [RouterLink, ZyppiLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mt-12 block border-t border-line bg-surface pb-6 pt-9' },
  template: `
    <div class="z-wrap flex flex-wrap gap-8">
      <div class="flex flex-[1_1_260px] flex-col items-start gap-3">
        <z-logo />
        <p class="text-ink2">Groceries from stores near you, on the web and in the app.</p>
        <!-- Play Store id for the customer app: still to be confirmed. -->
        <a class="z-btn z-btn--primary" href="https://play.google.com/store/apps/details?id=com.zyppi.one" rel="noopener">Customer app on Google Play</a>
      </div>
      @for (col of columns; track col.title) {
        <div class="flex min-w-[170px] flex-col gap-2.5">
          <b class="text-sm font-extrabold">{{ col.title }}</b>
          @for (l of col.links; track l.href) {
            @if (l.store) {
              <a [routerLink]="l.href" class="text-sm font-semibold text-ink2 no-underline hover:text-brand-text">{{ l.label }}</a>
            } @else {
              <a [href]="l.href" class="text-sm font-semibold text-ink2 no-underline hover:text-brand-text">{{ l.label }}</a>
            }
          }
        </div>
      }
    </div>
    <p class="z-wrap mt-7 text-[13px] text-ink3">© {{ year }} Zyppi</p>
  `,
})
export class SiteFooter {
  protected readonly year = new Date().getFullYear();
  protected readonly columns = [
    { title: 'Shop', links: [
      { label: 'Home', href: '/', store: false },
      { label: 'Orders', href: '/orders', store: true },
      { label: 'Account', href: '/account', store: true },
    ] },
    { title: 'Partner with us', links: [
      { label: 'Sell on Zyppi · seller app', href: '/sell', store: false },
      { label: 'Deliver with Zyppi · delivery app', href: '/deliver', store: false },
    ] },
    { title: 'Help', links: [
      { label: 'Contact us', href: '/contact', store: false },
      { label: 'Privacy policy', href: '/privacy-policy', store: false },
      { label: 'Terms of use', href: '/term-condition', store: false },
      { label: 'Delete account', href: '/delete-account', store: false },
    ] },
  ];
}
