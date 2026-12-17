import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { safeNext } from './safe-next';

/** Phone number, once, before the first order. No OTP (same as the app). */
@Component({
  selector: 'z-add-phone-page',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block px-5' },
    template: `
    <section class="mx-auto my-8 flex max-w-[460px] flex-col gap-3.5 rounded-card border border-line bg-surface p-7 shadow-card" aria-labelledby="t">
      <h1 id="t" class="text-[26px] font-extrabold">Add your phone number</h1>
      <p class="text-ink2">Your delivery partner uses it to reach you. Needed once, before your first order.</p>
      @if (auth.error(); as e) {
        <p class="z-error" role="alert">{{ e }}</p>
      }
      <form (ngSubmit)="save()" class="flex flex-col gap-3.5">
        <label class="z-field">Mobile number
          <span class="flex min-h-[52px] items-center gap-2.5 rounded-control border-[1.5px] border-line bg-surface px-3.5 focus-within:border-brand"><b class="text-base font-extrabold text-ink">+91</b>
            <input class="min-h-12 min-w-0 flex-1 border-0 bg-transparent text-base font-bold outline-none" type="tel" name="phone" autocomplete="tel-national" inputmode="numeric" required [(ngModel)]="phone" />
          </span>
        </label>
        <button type="submit" class="z-btn z-btn--primary z-btn--block" [disabled]="auth.busy()">Save and continue</button>
      </form>
    </section>
  `,
})
export class AddPhonePage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly next = safeNext(inject(ActivatedRoute).snapshot.queryParamMap.get('next'));
  protected phone = '';

  constructor() {
    this.auth.clearError();
    // Already has a number (or saved just now): carry on.
    effect(() => {
      if (this.auth.hasAccount() && this.auth.profileLoaded() && this.auth.phone()) {
        void this.router.navigateByUrl(this.next);
      }
    });
  }

  protected async save(): Promise<void> {
    await this.auth.savePhone(this.phone);
  }
}
