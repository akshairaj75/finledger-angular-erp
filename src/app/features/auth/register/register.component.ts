import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="register-page">
      <div class="register-card">
        <div class="header">
          <div class="brand">
            <span class="badge">FL</span>
            <div>
              <h1>Register New Company</h1>
              <p>Create an isolated company workspace and administrator account</p>
            </div>
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          <div class="grid-2">
            <div class="form-group">
              <label>Company Code *</label>
              <input type="text" formControlName="companyCode" placeholder="e.g. ACME" />
            </div>
            <div class="form-group">
              <label>Company Legal Name *</label>
              <input type="text" formControlName="legalName" placeholder="e.g. Acme Trading LLC" />
            </div>
          </div>

          <div class="grid-3">
            <div class="form-group">
              <label>TRN / Tax ID</label>
              <input type="text" formControlName="trn" placeholder="Optional VAT TRN" />
            </div>
            <div class="form-group">
              <label>Country Code *</label>
              <select formControlName="countryCode">
                <option value="AE">AE (UAE)</option>
                <option value="SA">SA (Saudi Arabia)</option>
                <option value="US">US (United States)</option>
                <option value="GB">GB (United Kingdom)</option>
                <option value="IN">IN (India)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Base Currency *</label>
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
              <label>Administrator Full Name *</label>
              <input type="text" formControlName="adminFullName" placeholder="e.g. Jane Doe" />
            </div>
            <div class="form-group">
              <label>Administrator Email *</label>
              <input type="email" formControlName="adminEmail" placeholder="admin@company.com" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label>Password (min 8 chars) *</label>
              <input type="password" formControlName="password" placeholder="••••••••" />
            </div>
            <div class="form-group">
              <label>Fiscal Year Start Month</label>
              <select formControlName="fiscalYearStartMonth">
                <option [ngValue]="1">January</option>
                <option [ngValue]="4">April</option>
                <option [ngValue]="7">July</option>
                <option [ngValue]="10">October</option>
              </select>
            </div>
          </div>

          <button type="submit" class="btn-submit" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Creating Company...' : 'Create Company & Sign In' }}
          </button>
        </form>

        <div class="footer-link">
          Already have an account? <a routerLink="/login">Sign in</a>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .register-page { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f1f5f9; padding: 24px; }
    .register-card { width: min(680px, 100%); background: #fff; border-radius: 14px; padding: 32px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
    .brand { display: flex; align-items: center; gap: 14px; margin-bottom: 24px; }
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

  loading = signal(false);

  form = this.fb.group({
    companyCode: ['', [Validators.required, Validators.maxLength(20)]],
    legalName: ['', [Validators.required, Validators.maxLength(200)]],
    trn: ['', [Validators.maxLength(20)]],
    countryCode: ['AE', [Validators.required]],
    baseCurrency: ['AED', [Validators.required]],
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
      countryCode: v.countryCode || 'AE',
      baseCurrency: v.baseCurrency || 'AED',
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
