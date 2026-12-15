import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LocationStore } from '../core/location/location.store';

/** "Where should we deliver?": browser location (on tap) or a PIN code. A native <dialog>. */
@Component({
  selector: 'z-location-picker',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg (close)="loc.closePicker()" (click)="backdrop($event)"
            class="m-auto w-[min(440px,calc(100vw-32px))] rounded-sheet border-0 bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
            aria-labelledby="loc-title">
      <div class="flex flex-col gap-4 p-6">
        <div class="flex items-start justify-between gap-3">
          <h2 id="loc-title" class="text-xl font-extrabold">Where should we deliver?</h2>
          <button type="button" (click)="loc.closePicker()" aria-label="Close"
                  class="grid size-9 flex-none cursor-pointer place-items-center rounded-full border-0 bg-surface2 text-lg">×</button>
        </div>
        <p class="text-sm text-ink2">Prices and stock depend on your area. You can browse without choosing.</p>

        <button type="button" class="z-btn z-btn--line z-btn--block" [disabled]="loc.status() === 'resolving'" (click)="loc.useBrowserLocation()">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
          Use my location
        </button>

        <div class="flex items-center gap-2.5 text-[13px] font-bold text-ink3"><span class="h-px flex-1 bg-line"></span>or<span class="h-px flex-1 bg-line"></span></div>

        <form (ngSubmit)="loc.usePin(pin)" class="flex gap-2">
          <label class="sr-only" for="pin">PIN code</label>
          <input id="pin" name="pin" class="z-input min-w-0 flex-1" inputmode="numeric" maxlength="6" autocomplete="postal-code"
                 placeholder="6-digit PIN code" [(ngModel)]="pin" />
          <button type="submit" class="z-btn z-btn--primary" [disabled]="loc.status() === 'resolving'">Check</button>
        </form>

        @if (loc.status() === 'resolving') {
          <p class="text-sm font-semibold text-ink2" role="status">Checking…</p>
        }
        @if (loc.error(); as e) {
          <p class="z-error" role="alert">{{ e }}</p>
        }
      </div>
    </dialog>
  `,
})
export class LocationPicker {
  protected readonly loc = inject(LocationStore);
  protected pin = '';
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const d = this.dlg().nativeElement;
      if (this.loc.pickerOpen() && !d.open) d.showModal();
      if (!this.loc.pickerOpen() && d.open) d.close();
    });
  }

  /** A click on the backdrop (outside the panel) closes it. */
  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) this.loc.closePicker();
  }
}
