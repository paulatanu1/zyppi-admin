import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Functions } from '@angular/fire/functions';
import { ServiceArea } from '../core/catalog/catalog.models';
import { CatalogService } from '../core/catalog/catalog.service';
import { isPinCode, nearestServiceableArea } from '../core/location/geo';
import { LocationStore } from '../core/location/location.store';
import { browserPosition, geocodePin, pinErrorMessage, positionErrorMessage } from '../core/location/places';
import { Address } from '../core/orders/order.models';
import { OrderService } from '../core/orders/order.service';

const LABELS = ['Home', 'Work', 'Other'];

/**
 * Add or edit a saved address (users/{uid}/addresses). The delivery point
 * (lat/lng) comes from the browser's location or the PIN code; placeOrder
 * checks it against the service areas, so an address outside every area
 * can't be saved here.
 */
@Component({
  selector: 'z-address-form',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form (ngSubmit)="save()" class="flex flex-col gap-4" novalidate>
      <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
        <legend class="mb-2 text-sm font-extrabold">Delivery point</legend>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="z-btn z-btn--line" (click)="useMyLocation()" [disabled]="locating()">
            {{ locating() ? 'Finding you…' : 'Use my location' }}
          </button>
          <span class="text-sm text-ink3">or fill the PIN code below and tap “Find PIN”.</span>
        </div>
        @if (point(); as pt) {
          <p class="text-sm font-bold" [class]="area() ? 'text-ok' : 'text-danger'" role="status">
            @if (area(); as a) { ✓ We deliver here ({{ a.name }}). }
            @else { We don't deliver to this point yet. }
            <span class="font-semibold text-ink3"> · {{ pt.lat.toFixed(4) }}, {{ pt.lng.toFixed(4) }}</span>
          </p>
        }
        @if (pointError()) { <p class="z-error" role="alert">{{ pointError() }}</p> }
      </fieldset>

      <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Save as">
        @for (l of labels; track l) {
          <button type="button" role="radio" [attr.aria-checked]="label === l" (click)="label = l"
                  class="cursor-pointer rounded-full border-[1.5px] px-4 py-2 text-sm font-bold"
                  [class]="label === l ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-surface text-ink'">{{ l }}</button>
        }
      </div>

      <label class="z-field">House / flat, building, street
        <input class="z-input" name="line1" [(ngModel)]="line1" required maxlength="300" autocomplete="address-line1" />
      </label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="z-field">Area / locality
          <input class="z-input" name="area" [(ngModel)]="areaName" maxlength="100" autocomplete="address-level3" />
        </label>
        <label class="z-field">Landmark (optional)
          <input class="z-input" name="landmark" [(ngModel)]="landmark" maxlength="200" />
        </label>
        <label class="z-field">City / town
          <input class="z-input" name="city" [(ngModel)]="city" required maxlength="100" autocomplete="address-level2" />
        </label>
        <label class="z-field">State
          <input class="z-input" name="state" [(ngModel)]="state" maxlength="100" autocomplete="address-level1" />
        </label>
        <label class="z-field">PIN code
          <span class="flex gap-2">
            <input class="z-input min-w-0 flex-1" name="postalCode" [(ngModel)]="postalCode" required inputmode="numeric" maxlength="6" autocomplete="postal-code" />
            <button type="button" class="z-btn z-btn--line shrink-0" (click)="findPin()" [disabled]="locating()">Find PIN</button>
          </span>
        </label>
      </div>
      <label class="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="isDefault" [(ngModel)]="isDefault" class="size-4 accent-brand" /> Make this my default address
      </label>

      @if (error()) { <p class="z-error" role="alert">{{ error() }}</p> }
      <div class="flex flex-wrap gap-3">
        <button type="submit" class="z-btn z-btn--primary" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save address' }}</button>
        <button type="button" class="z-btn z-btn--line" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
})
export class AddressForm implements OnInit {
  /** The address being edited; null adds a new one. */
  readonly address = input<Address | null>(null);
  /** The account's other addresses (one default at a time). */
  readonly others = input<readonly Address[]>([]);
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  private readonly orders = inject(OrderService);
  private readonly catalog = inject(CatalogService);
  private readonly fns = inject(Functions);
  private readonly loc = inject(LocationStore);

  protected readonly labels = LABELS;
  protected label = 'Home';
  protected line1 = '';
  protected areaName = '';
  protected landmark = '';
  protected city = '';
  protected state = '';
  protected postalCode = '';
  protected isDefault = false;

  protected readonly point = signal<{ lat: number; lng: number } | null>(null);
  private readonly areas = signal<ServiceArea[]>([]);
  protected readonly area = computed(() => {
    const p = this.point();
    return p ? nearestServiceableArea(this.areas(), p.lat, p.lng) : null;
  });
  protected readonly locating = signal(false);
  protected readonly saving = signal(false);
  protected readonly pointError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const a = this.address();
    if (a) {
      this.label = a.label;
      this.line1 = a.line1;
      this.areaName = a.area;
      this.landmark = a.landmark ?? '';
      this.city = a.city;
      this.state = a.state;
      this.postalCode = a.postalCode;
      this.isDefault = a.isDefault;
      this.point.set({ lat: a.lat, lng: a.lng });
    } else {
      this.isDefault = !this.others().length;
      // The point the shopper already chose with "Use my location" or a PIN.
      const p = this.loc.place();
      if (p && p.source !== 'address') this.point.set({ lat: p.lat, lng: p.lng });
    }
    this.catalog.serviceAreas().then((a) => this.areas.set(a)).catch(() => this.pointError.set('Could not check delivery areas. Please try again.'));
  }

  protected async useMyLocation(): Promise<void> {
    this.locating.set(true);
    this.pointError.set(null);
    try {
      this.point.set(await browserPosition());
    } catch (e) {
      this.pointError.set(positionErrorMessage(e));
    } finally {
      this.locating.set(false);
    }
  }

  protected async findPin(): Promise<void> {
    const pin = this.postalCode.trim();
    if (!isPinCode(pin)) {
      this.pointError.set('Enter a 6-digit PIN code.');
      return;
    }
    this.locating.set(true);
    this.pointError.set(null);
    try {
      await this.catalog.session();
      const place = await geocodePin(this.fns, pin);
      this.point.set({ lat: place.lat, lng: place.lng });
      if (!this.city && place.town) this.city = place.town;
      if (!this.areaName && place.area) this.areaName = place.area;
      if (!this.state && place.state) this.state = place.state;
    } catch (e) {
      this.pointError.set(pinErrorMessage(e, pin));
    } finally {
      this.locating.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const point = this.point();
    if (!this.line1.trim() || !this.city.trim() || !isPinCode(this.postalCode.trim())) {
      this.error.set('Fill in the house / street, city and a 6-digit PIN code.');
      return;
    }
    if (!point) {
      this.error.set('Set the delivery point: tap “Use my location” or “Find PIN”.');
      return;
    }
    const area = this.area();
    if (!area) {
      this.error.set('We don\'t deliver to this point yet, so it can\'t be used for orders.');
      return;
    }
    this.saving.set(true);
    try {
      const id = await this.orders.saveAddress(
        this.address()?.id ?? null,
        {
          label: this.label,
          line1: this.line1,
          area: this.areaName,
          city: this.city,
          state: this.state,
          postalCode: this.postalCode,
          landmark: this.landmark || null,
          lat: point.lat,
          lng: point.lng,
          serviceAreaId: area.id,
          isDefault: this.isDefault,
        },
        this.others(),
      );
      this.saved.emit(id);
    } catch {
      this.error.set('Couldn\'t save the address. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
