import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { LocaleService } from '../../../core/services/locale.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <div class="register-page">
      <div class="register-card">
        <div class="header-row">
          <div class="brand">
            <span class="badge">FL</span>
            <div>
              <h1>{{ 'register.title' | translate }}</h1>
              <p>{{ 'register.subtitle' | translate }}</p>
            </div>
          </div>

          <div class="lang-switch">
            <button
              *ngFor="let loc of localeService.availableLocales()"
              type="button"
              class="lang-btn"
              [class.active]="loc.code === localeService.locale()"
              (click)="localeService.setLocale(loc.code)"
            >
              {{ loc.nativeName }}
            </button>
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          <div class="grid-2">
            <div class="form-group">
              <label>{{ 'register.companyCode' | translate }}</label>
              <input type="text" formControlName="companyCode" [placeholder]="'register.companyCodePlaceholder' | translate" />
            </div>
            <div class="form-group">
              <label>{{ 'register.companyLegalName' | translate }}</label>
              <input type="text" formControlName="legalName" [placeholder]="'register.companyLegalNamePlaceholder' | translate" />
            </div>
          </div>

          <div class="grid-3">
            <div class="form-group">
              <label>{{ 'register.trnTaxId' | translate }}</label>
              <input type="text" formControlName="trn" [placeholder]="'register.trnPlaceholder' | translate" />
            </div>
            <div class="form-group">
              <label>{{ 'register.countryCode' | translate }}</label>
              <select formControlName="countryCode">
                <option value="AE">{{ 'settings.countries.AE' | translate }}</option>
                <option value="SA">{{ 'settings.countries.SA' | translate }}</option>
                <option value="US">{{ 'settings.countries.US' | translate }}</option>
                <option value="GB">{{ 'settings.countries.GB' | translate }}</option>
              </select>
            </div>
            <div class="form-group">
              <label>{{ 'register.baseCurrency' | translate }}</label>
              <select formControlName="baseCurrency">
                <option value="AED">AED</option>
                <option value="SAR">SAR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          </div>

          <hr />

          <div class="grid-2">
            <div class="form-group">
              <label>{{ 'register.adminFullName' | translate }}</label>
              <input type="text" formControlName="adminFullName" [placeholder]="'register.adminFullNamePlaceholder' | translate" />
            </div>
            <div class="form-group">
              <label>{{ 'register.adminEmail' | translate }}</label>
              <input type="email" formControlName="adminEmail" [placeholder]="'register.adminEmailPlaceholder' | translate" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label>{{ 'register.passwordMin' | translate }}</label>
              <input type="password" formControlName="password" placeholder="••••••••" />
            </div>
            <div class="form-group">
              <label>{{ 'register.fiscalYearStartMonth' | translate }}</label>
              <select formControlName="fiscalYearStartMonth">
                <option [ngValue]="1">{{ 'settings.months.1' | translate }}</option>
                <option [ngValue]="4">{{ 'settings.months.4' | translate }}</option>
                <option [ngValue]="7">{{ 'settings.months.7' | translate }}</option>
                <option [ngValue]="10">{{ 'settings.months.10' | translate }}</option>
              </select>
            </div>
          </div>

          <button type="submit" class="btn-submit" [disabled]="loading() || form.invalid">
            {{ (loading() ? 'register.creatingCompany' : 'register.createCompanySignIn') | translate }}
          </button>
        </form>

        <div class="footer-link">
          {{ 'register.alreadyHaveAccount' | translate }} <a routerLink="/login">{{ 'register.signInLink' | translate }}</a>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .register-page { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f1f5f9; padding: 24px; }
    .register-card { width: min(680px, 100%); background: #fff; border-radius: 14px; padding: 32px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 24px; flex-wrap: wrap; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .lang-switch { display: flex; gap: 6px; }
    .lang-btn { border: 1px solid #cbd5e1; background: #fff; color: #334155; border-radius: 6px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .lang-btn.active { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
    .badge { width: 44px; height: 44px; border-radius: 10px; background: #1e3a8a; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 18px; }
    h1 { margin: 0; font-size: 22px; color: #0f172a; }
    p { margin: 4px 0 0; font-size: 13px; color: #64748b; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
    @media (max-width: 640px) { .grid-2, .grid-3 { grid-template-columns: 1fr; } }
    .form-group { display: flex; flex-direction: column; margin-bottom: 14px; }
    label { font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px; }
    input, select { padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 12px 0 18px; }
    .btn-submit { width: 100%; padding: 12px; border: none; border-radius: 8px; background: #1d4ed8; color: #fff; font-weight: 600; font-size: 15px; cursor: pointer; margin-top: 6px; }
    .btn-submit:disabled { opacity: 0.6; cursor: not-allowed; }
    .footer-link { text-align: center; margin-top: 18px; font-size: 13px; color: #475569; }
    .footer-link a { color: #1d4ed8; font-weight: 600; text-decoration: none; }
  `]
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private notification = inject(NotificationService);
  private router = inject(Router);
  public localeService = inject(LocaleService);

  loading = signal(false);

  form = this.fb.group({
    companyCode: ['', [Validators.required, Validators.maxLength(20)]],
    legalName: ['', [Validators.required, Validators.maxLength(200)]],
    trn: ['', [Validators.maxLength(20)]],
    countryCode: ['SA', [Validators.required]],
    baseCurrency: ['SAR', [Validators.required]],
    fiscalYearStartMonth: [1],
    adminFullName: ['', [Validators.required, Validators.maxLength(150)]],
    adminEmail: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]]
  });

  onSubmit(): void {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    const v = this.form.getRawValue();
    this.authService.registerCompany({
      companyCode: v.companyCode!,
      legalName: v.legalName!,
      trn: v.trn || undefined,
      countryCode: v.countryCode || 'SA',
      baseCurrency: v.baseCurrency || 'SAR',
      fiscalYearStartMonth: v.fiscalYearStartMonth || 1,
      adminFullName: v.adminFullName!,
      adminEmail: v.adminEmail!,
      password: v.password!
    }).subscribe({
      next: () => {
        this.loading.set(false);
        this.notification.success('Company registered and workspace initialized!');
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.notification.error(err?.error?.message || 'Registration failed');
      }
    });
  }
}
