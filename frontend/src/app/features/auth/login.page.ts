import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { safeNext } from './safe-next';

/** "Log in to place your order": Google, or email + password. */
@Component({
  selector: 'z-login-page',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block px-5' },
    template: `
    <section class="mx-auto my-8 flex max-w-[460px] flex-col gap-3.5 rounded-card border border-line bg-surface p-7 shadow-card" aria-labelledby="t">
      <h1 id="t" class="text-[26px] font-extrabold">Log in to place your order</h1>
      <p class="text-ink2">Your cart is saved. Log in or create an account to check out.</p>

      <button type="button" class="z-btn z-btn--line z-btn--block gap-2.5" [disabled]="auth.busy()" (click)="google()">
        <span aria-hidden="true" class="size-[22px] rounded-full border border-[#dadce0] bg-white text-center font-[Arial] text-sm font-extrabold leading-5 text-[#4285f4]">G</span> Continue with Google
      </button>
      <div class="flex items-center gap-2.5 text-[13px] font-bold text-ink3"><span class="h-px flex-1 bg-line"></span>or<span class="h-px flex-1 bg-line"></span></div>

      @if (resetSent()) {
        <p class="rounded-control bg-ok-soft px-3 py-2.5 font-bold text-ok">Password reset link sent to {{ email }}.</p>
      }
      @if (auth.error(); as e) {
        <p class="z-error" role="alert">{{ e }}</p>
      }

      <form (ngSubmit)="login()" class="flex flex-col gap-3.5">
        <label class="z-field">Email
          <input class="z-input" type="email" name="email" autocomplete="email" required [(ngModel)]="email" />
        </label>
        <label class="z-field">Password
          <input class="z-input" type="password" name="password" autocomplete="current-password" required [(ngModel)]="password" />
        </label>
        <button type="button" class="min-h-11 cursor-pointer self-end border-0 bg-transparent py-1.5 text-sm font-extrabold text-brand-text" (click)="reset()">Forgot password?</button>
        <button type="submit" class="z-btn z-btn--primary z-btn--block" [disabled]="auth.busy()">Log in</button>
      </form>

      <p class="text-center text-ink2">New to Zyppi? <a routerLink="/register" class="font-extrabold text-brand-text" [queryParams]="{ next: next }">Create an account</a></p>
    </section>
  `,
})
export class LoginPage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly next = safeNext(inject(ActivatedRoute).snapshot.queryParamMap.get('next'));
  protected email = '';
  protected password = '';
  protected readonly resetSent = signal(false);

  constructor() {
    this.auth.clearError();
  }

  protected async google(): Promise<void> {
    if (await this.auth.loginWithGoogle()) await this.router.navigateByUrl(this.next);
  }

  protected async login(): Promise<void> {
    if (await this.auth.loginWithEmail(this.email, this.password)) await this.router.navigateByUrl(this.next);
  }

  protected async reset(): Promise<void> {
    this.resetSent.set(false);
    if (await this.auth.sendPasswordReset(this.email)) this.resetSent.set(true);
  }
}
