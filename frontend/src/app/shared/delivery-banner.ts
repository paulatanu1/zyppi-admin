import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LocationStore } from '../core/location/location.store';

/** Non-blocking notice under the header: no location yet, or not deliverable here. */
@Component({
  selector: 'z-delivery-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (loc.status()) {
      @case ('unset') {
        <div class="border-b border-line bg-brand-soft">
          <p class="z-wrap flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm font-semibold text-brand-text">
            Choose your location to see prices and stock for your area.
            <button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-extrabold text-brand-text underline" (click)="loc.openPicker()">Choose location</button>
          </p>
        </div>
      }
      @case ('unserviceable') {
        <div class="border-b border-line bg-warn-soft" role="status">
          <p class="z-wrap flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm font-semibold text-warn">
            We don't deliver to {{ loc.place()?.source === 'gps' ? 'your location' : loc.place()?.label }} yet. You can still browse; prices shown are standard prices.
            <button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-extrabold text-warn underline" (click)="loc.openPicker()">Change location</button>
          </p>
        </div>
      }
    }
  `,
})
export class DeliveryBanner {
  protected readonly loc = inject(LocationStore);
}
