import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../../core/auth/auth-errors';
import { safeNext } from './safe-next';

/** Create an account: Google, or name + email + password (guest is upgraded in place). */
@Component({
  selector: 'z-register-page',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block px-5' },
    template: `
    <section class="mx-auto my-8 flex max-w-[460px] flex-col gap-3.5 rounded-card border border-line bg-surface p-7 shadow-card" aria-labelledby="t">
      <h1 id="t" class="text-[26px] font-extrabold">Create your account</h1>

      <button type="button" class="z-btn z-btn--line z-btn--block gap-2.5" [disabled]="auth.busy()" (click)="google()">
        <span aria-hidden="true" class="size-[22px] rounded-full border border-[#dadce0] bg-white text-center font-[Arial] text-sm font-extrabold leading-5 text-[#4285f4]">G</span> Continue with Google
      </button>
      <div class="flex items-center gap-2.5 text-[13px] font-bold text-ink3"><span class="h-px flex-1 bg-line"></span>or<span class="h-px flex-1 bg-line"></span></div>

      @if (formError() || auth.error(); as e) {
        <p class="z-error" role="alert">{{ e }}</p>
      }

      <form (ngSubmit)="register()" class="flex flex-col gap-3.5">
        <label class="z-field">Full name
          <input class="z-input" name="name" autocomplete="name" required maxlength="100" [(ngModel)]="name" />
        </label>
        <label class="z-field">Email
          <input class="z-input" type="email" name="email" autocomplete="email" required [(ngModel)]="email" />
        </label>
        <label class="z-field">Password
          <input class="z-input" type="password" name="password" autocomplete="new-password" required [minlength]="min" [(ngModel)]="password" />
        </label>
        <label class="flex items-start gap-2.5 text-sm font-semibold leading-snug text-ink2"><input type="checkbox" class="m-0 size-5 flex-none accent-brand" name="agree" [(ngModel)]="agree" />
          <span>I agree to the <a href="/term-condition" class="text-brand-text">Terms</a> and <a href="/privacy-policy" class="text-brand-text">Privacy policy</a></span>
        </label>
        <button type="submit" class="z-btn z-btn--primary z-btn--block" [disabled]="auth.busy()">Create account</button>
      </form>

      <p class="text-center text-ink2">Already have an account? <a routerLink="/login" class="font-extrabold text-brand-text" [queryParams]="{ next: next }">Log in</a></p>
    </section>
  `,
})
export class RegisterPage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly next = safeNext(inject(ActivatedRoute).snapshot.queryParamMap.get('next'));
  protected readonly min = MIN_PASSWORD_LENGTH;
  protected name = '';
  protected email = '';
  protected password = '';
  protected agree = false;
  protected readonly formError = signal<string | null>(null);

  constructor() {
    this.auth.clearError();
  }

  protected async google(): Promise<void> {
    if (await this.auth.loginWithGoogle()) await this.router.navigateByUrl(this.next);
  }

  protected async register(): Promise<void> {
    this.auth.clearError();
    this.formError.set(this.check());
    if (this.formError()) return;
    if (await this.auth.register(this.name, this.email, this.password)) await this.router.navigateByUrl(this.next);
  }

  private check(): string | null {
    if (!this.name.trim()) return 'Enter your name.';
    if (!isValidEmail(this.email)) return 'Enter a valid email address.';
    if (this.password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`;
    if (!this.agree) return 'Please agree to the Terms and Privacy policy.';
    return null;
  }
}
