import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { CompanyUpdateRequest, ZatcaStatusInfo } from '../models/settings.model';
import { SettingsService } from '../services/settings.service';

@Component({
  selector: 'app-company-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, HasPermissionDirective, TranslatePipe],
  template: `
    <div class="settings-page">
      <div class="page-header">
        <div>
          <h2>{{ 'settings.companyTitle' | translate }}</h2>
          <p class="subtitle">{{ 'settings.companySubtitle' | translate }}</p>
        </div>
      </div>

      <div class="card">
        <form [formGroup]="form" (ngSubmit)="save()" class="form-grid">

          <!-- Company Logo Upload -->
          <div class="logo-section full-width">
            <div class="logo-preview">
              <img *ngIf="logoPreviewUrl()" [src]="logoPreviewUrl()" alt="Company Logo" class="logo-img" />
              <div *ngIf="!logoPreviewUrl()" class="logo-placeholder">{{ 'settings.noLogo' | translate }}</div>
            </div>

            <div class="logo-details">
              <label class="logo-title">{{ 'settings.companyLogo' | translate }}</label>
              <p class="logo-hint">{{ 'settings.logoHint' | translate }}</p>

              <div class="logo-buttons">
                <input #fileInput
                       type="file"
                       (change)="onFileSelected($event)"
                       accept="image/png,image/jpeg"
                       style="display: none;" />

                <button type="button" class="btn-secondary" (click)="fileInput.click()">
                  {{ logoPreviewUrl() ? ('settings.changeLogo' | translate) : ('settings.uploadLogo' | translate) }}
                </button>

                <button type="button"
                        class="btn-danger"
                        *ngIf="logoPreviewUrl()"
                        (click)="onRemoveLogo(fileInput)">
                  {{ 'settings.removeLogo' | translate }}
                </button>
              </div>
            </div>
          </div>

          <!-- Existing Form Fields -->
          <div class="form-group">
            <label>{{ 'settings.legalName' | translate }} *</label>
            <input type="text" formControlName="legalName" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.legalNameAr' | translate }}</label>
            <input type="text" formControlName="legalNameAr" dir="rtl" placeholder="الاسم القانوني للشركة" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.trnVat' | translate }}</label>
            <input type="text" formControlName="trn" placeholder="100xxxxxxxxxxxx" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.countryCode' | translate }} *</label>
            <select formControlName="countryCode">
              <option value="AE">{{ 'settings.countries.AE' | translate }}</option>
              <option value="SA">{{ 'settings.countries.SA' | translate }}</option>
              <option value="US">{{ 'settings.countries.US' | translate }}</option>
              <option value="GB">{{ 'settings.countries.GB' | translate }}</option>
            </select>
          </div>

          <div class="form-group">
            <label>{{ 'settings.baseCurrency' | translate }} *</label>
            <select formControlName="baseCurrency">
              <option value="AED">{{ 'settings.currencies.AED' | translate }}</option>
              <option value="SAR">{{ 'settings.currencies.SAR' | translate }}</option>
              <option value="USD">{{ 'settings.currencies.USD' | translate }}</option>
              <option value="EUR">{{ 'settings.currencies.EUR' | translate }}</option>
              <option value="GBP">{{ 'settings.currencies.GBP' | translate }}</option>
            </select>
          </div>

          <div class="form-group">
            <label>{{ 'settings.fiscalYearStartMonth' | translate }} *</label>
            <select formControlName="fiscalYearStartMonth">
              <option *ngFor="let m of months" [value]="m.val">{{ 'settings.months.' + m.val | translate }}</option>
            </select>
          </div>

          <div class="form-group">
            <label>{{ 'settings.corporateEmail' | translate }}</label>
            <input type="email" formControlName="email" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.phoneNumber' | translate }}</label>
            <input type="text" formControlName="phone" />
          </div>

          <div class="form-group full-width">
            <label>{{ 'settings.registeredAddress' | translate }}</label>
            <textarea rows="2" formControlName="address"></textarea>
          </div>

          <div class="form-group full-width">
            <label>{{ 'settings.registeredAddressAr' | translate }}</label>
            <textarea rows="2" formControlName="addressAr" dir="rtl" placeholder="الرياض، حي العليا، طريق الملك فهد"></textarea>
          </div>

          <div class="section-divider full-width">
            <h4>{{ 'settings.saudiNationalAddress' | translate }}</h4>
          </div>

          <div class="form-group">
            <label>{{ 'settings.crNumber' | translate }}</label>
            <input type="text" formControlName="crNumber" placeholder="1010xxxxxx" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.streetName' | translate }}</label>
            <input type="text" formControlName="streetName" placeholder="King Fahd Rd" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.buildingNumber' | translate }}</label>
            <input type="text" formControlName="buildingNumber" placeholder="1234" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.district' | translate }}</label>
            <input type="text" formControlName="district" placeholder="Olaya" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.city' | translate }}</label>
            <input type="text" formControlName="city" placeholder="Riyadh" />
          </div>

          <div class="form-group">
            <label>{{ 'settings.postalCode' | translate }}</label>
            <input type="text" formControlName="postalCode" placeholder="12345" />
          </div>

          <div class="form-group full-width">
            <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;font-weight:500;">
              <input type="checkbox" formControlName="allowNegativeStock" style="width:auto;" />
              <span>{{ 'settings.allowNegativeStock' | translate }}</span>
            </label>
          </div>

          <div class="form-actions full-width" *appHasPermission="['COMPANY_EDIT', 'SETTINGS_EDIT']">
            <span class="profile-saved-pill" *ngIf="saveSuccess() as okMsg">✓ {{ okMsg }}</span>
            <span class="profile-error-pill" *ngIf="saveError() as errMsg">{{ errMsg }}</span>
            <button type="submit" class="btn-primary" [disabled]="saving() || form.invalid || !hasProfileChanges()">
              <span class="btn-spinner" *ngIf="saving()"></span>
              {{ saving() ? ('settings.savingCompanyProfile' | translate) : ('settings.saveCompanyProfile' | translate) }}
            </button>
          </div>
        </form>
      </div>

      <!-- ZATCA E-Invoicing Card -->
      <div class="card zatca-card">
        <div class="zatca-header">
          <div>
            <h3>ZATCA E-Invoicing (Fatoora Phase 2)</h3>
            <p class="subtitle">Manage cryptographic onboarding (CSID) and invoice hash chain status.</p>
          </div>
          <div class="zatca-badges" *ngIf="zatcaStatus() as zs">
            <span class="badge badge-env">{{ zs.environment }}</span>
            <span class="badge" [ngClass]="zs.productionOnboarded ? 'badge-ok' : 'badge-pending'">
              {{ zs.productionOnboarded ? 'Production Onboarded' : (zs.complianceOnboarded ? 'Compliance Only' : 'Not Onboarded') }}
            </span>
          </div>
        </div>

        <div class="zatca-meta" *ngIf="zatcaStatus() as zs">
          <div class="meta-item">
            <span class="meta-label">ICV Counter</span>
            <span class="meta-value">{{ zs.icvCounter }}</span>
          </div>
          <div class="meta-item" *ngIf="zs.onboardedAt">
            <span class="meta-label">Onboarded At</span>
            <span class="meta-value">{{ zs.onboardedAt | date:'medium' }}</span>
          </div>
          <div class="meta-item" *ngIf="zs.csidExpiresAt">
            <span class="meta-label">CSID Expires At</span>
            <span class="meta-value">
              {{ zs.csidExpiresAt | date:'mediumDate' }}
              <span *ngIf="zs.expiringSoon" class="badge badge-pending" style="margin-left:0.4rem;">Expiring Soon</span>
            </span>
          </div>
        </div>

        <div class="zatca-onboard-row" *appHasPermission="['COMPANY_EDIT', 'SETTINGS_EDIT']">
          <div class="form-group" *ngIf="authService.isSuperAdmin()" style="min-width: 170px;">
            <label for="zatcaEnv">ZATCA Environment</label>
            <select
              id="zatcaEnv"
              [ngModel]="zatcaEnvironment()"
              (ngModelChange)="zatcaEnvironment.set($event)"
            >
              <option value="SANDBOX">SANDBOX</option>
              <option value="SIMULATION">SIMULATION</option>
              <option value="PRODUCTION">PRODUCTION</option>
            </select>
          </div>
          <div class="form-group" style="flex:1;">
            <label for="zatcaOtp">ZATCA Portal OTP</label>
            <input
              id="zatcaOtp"
              type="text"
              [ngModel]="zatcaOtp()"
              (ngModelChange)="zatcaOtp.set($event)"
              placeholder="Enter 6-digit OTP from Fatoora portal (e.g. 123345)"
            />
          </div>
          <button
            type="button"
            class="btn-primary"
            [disabled]="onboarding() || !zatcaOtp().trim()"
            (click)="onboardZatca()"
          >
            {{
              onboarding()
                ? 'Onboarding...'
                : (isSwitchingZatcaEnv() ? 'Switch & Onboard' : 'Onboard with ZATCA')
            }}
          </button>
          <button
            *ngIf="zatcaStatus()?.productionOnboarded && !isSwitchingZatcaEnv()"
            type="button"
            class="btn-secondary"
            [disabled]="renewing() || !zatcaOtp().trim()"
            (click)="renewZatcaCsid()"
          >
            {{ renewing() ? 'Renewing...' : 'Renew CSID' }}
          </button>
        </div>

        <p class="zatca-hint" *appHasPermission="['COMPANY_EDIT', 'SETTINGS_EDIT']">
          Use <strong>{{ isSwitchingZatcaEnv() ? 'Switch &amp; Onboard' : 'Onboard with ZATCA' }}</strong> for initial setup or changing environments (resets ICV/PIH). Use <strong>Renew CSID</strong> only to refresh an expiring certificate in the current environment.
        </p>

        <p *ngIf="zatcaFeedback()" class="zatca-feedback-ok">{{ zatcaFeedback() }}</p>
        <p *ngIf="zatcaError()" class="zatca-feedback-err">{{ zatcaError() }}</p>
      </div>
    </div>
  `,
  styles: [`
    .settings-page { padding: 1.5rem; width: 100%; }
    .page-header { margin-bottom: 1.5rem; }
    .page-header h2 { margin: 0; font-size: 1.45rem; color: #0f172a; }
    .subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.875rem; }
    .card {
      background: #ffffff;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      padding: 1.75rem;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.25rem;
    }
    .full-width { grid-column: 1 / -1; }
    .form-group { display: flex; flex-direction: column; gap: 0.35rem; }
    .form-group label { font-size: 0.82rem; font-weight: 600; color: #334155; }
    .form-group input, .form-group select, .form-group textarea {
      padding: 0.6rem 0.85rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.9rem;
    }
    .form-actions { display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.5rem; }
    .btn-primary {
      background: #2563eb;
      color: #fff;
      border: none;
      padding: 0.65rem 1.35rem;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
    }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-spinner {
      width: 14px;
      height: 14px;
      border: 2px solid rgba(255, 255, 255, 0.4);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .profile-saved-pill { padding: 0.45rem 0.85rem; border-radius: 8px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.85rem; font-weight: 600; }
    .profile-error-pill { padding: 0.45rem 0.85rem; border-radius: 8px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 0.85rem; font-weight: 600; }

    /* Logo section */
    .logo-section {
      display: flex;
      gap: 1.25rem;
      align-items: center;
      padding: 1rem;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }
    .logo-preview {
      width: 100px;
      height: 100px;
      min-width: 100px;
      border-radius: 6px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .logo-img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .logo-placeholder {
      font-size: 0.75rem;
      color: #94a3b8;
      font-weight: 500;
    }
    .logo-details {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    .logo-title {
      font-size: 0.9rem;
      font-weight: 600;
      color: #1e293b;
    }
    .logo-hint {
      margin: 0;
      font-size: 0.8rem;
      color: #64748b;
    }
    .logo-buttons {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }
    .btn-secondary {
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #cbd5e1;
      padding: 0.4rem 0.85rem;
      border-radius: 6px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-secondary:hover { background: #e2e8f0; }
    .btn-danger {
      background: #fff;
      color: #dc2626;
      border: 1px solid #fca5a5;
      padding: 0.4rem 0.85rem;
      border-radius: 6px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-danger:hover { background: #fee2e2; }
    .section-divider { border-top: 1px solid #e2e8f0; padding-top: 1rem; margin-top: 0.25rem; }
    .section-divider h4 { margin: 0; font-size: 0.95rem; color: #1e293b; }
    .zatca-card { margin-top: 1.5rem; }
    .zatca-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1rem; }
    .zatca-header h3 { margin: 0; font-size: 1.15rem; color: #0f172a; }
    .zatca-badges { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .badge { padding: 0.25rem 0.65rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; }
    .badge-env { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
    .badge-ok { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .badge-pending { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
    .zatca-meta { display: flex; gap: 2rem; margin-bottom: 1.25rem; padding: 0.75rem 1rem; background: #f8fafc; border-radius: 8px; }
    .meta-item { display: flex; flex-direction: column; gap: 0.15rem; }
    .meta-label { font-size: 0.75rem; color: #64748b; font-weight: 600; }
    .meta-value { font-size: 0.95rem; color: #0f172a; font-weight: 700; }
    .zatca-onboard-row { display: flex; align-items: flex-end; gap: 1rem; }
    .zatca-hint { margin: 0.6rem 0 0; color: #64748b; font-size: 0.8rem; }
    .zatca-feedback-ok { margin: 0.75rem 0 0; color: #047857; font-size: 0.875rem; font-weight: 600; }
    .zatca-feedback-err { margin: 0.75rem 0 0; color: #dc2626; font-size: 0.875rem; font-weight: 600; }
  `]
})
export class CompanySettingsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private settingsService = inject(SettingsService);
  authService = inject(AuthService);
  private notification = inject(NotificationService);

  saving = signal<boolean>(false);
  saveSuccess = signal<string | null>(null);
  saveError = signal<string | null>(null);
  hasExistingLogo = signal<boolean>(false);
  removeLogo = signal<boolean>(false);
  logoPreviewUrl = signal<string | null>(null);

  zatcaStatus = signal<ZatcaStatusInfo | null>(null);
  zatcaEnvironment = signal<'SANDBOX' | 'SIMULATION' | 'PRODUCTION'>('SANDBOX');
  zatcaOtp = signal<string>('');
  onboarding = signal<boolean>(false);
  renewing = signal<boolean>(false);
  zatcaFeedback = signal<string | null>(null);
  zatcaError = signal<string | null>(null);

  selectedLogoFile: File | null = null;

  months = [
    { val: 1, label: 'January' }, { val: 2, label: 'February' }, { val: 3, label: 'March' },
    { val: 4, label: 'April' }, { val: 5, label: 'May' }, { val: 6, label: 'June' },
    { val: 7, label: 'July' }, { val: 8, label: 'August' }, { val: 9, label: 'September' },
    { val: 10, label: 'October' }, { val: 11, label: 'November' }, { val: 12, label: 'December' }
  ];

  form = this.fb.nonNullable.group({
    legalName: ['', Validators.required],
    legalNameAr: [''],
    trn: [''],
    countryCode: ['SA', Validators.required],
    baseCurrency: ['SAR', Validators.required],
    fiscalYearStartMonth: [1, Validators.required],
    email: [''],
    phone: [''],
    address: [''],
    addressAr: [''],
    crNumber: [''],
    streetName: [''],
    buildingNumber: [''],
    district: [''],
    city: [''],
    postalCode: [''],
    allowNegativeStock: [false]
  });

  ngOnInit(): void {
    this.loadZatcaStatus();
    this.settingsService.getCurrentCompany().subscribe({
      next: (company) => {
        this.form.patchValue({
          legalName: company.legalName,
          legalNameAr: company.legalNameAr || '',
          trn: company.trn || '',
          countryCode: company.countryCode,
          baseCurrency: company.baseCurrency,
          fiscalYearStartMonth: company.fiscalYearStartMonth,
          email: company.email || '',
          phone: company.phone || '',
          address: company.address || '',
          addressAr: company.addressAr || '',
          crNumber: company.crNumber || '',
          streetName: company.streetName || '',
          buildingNumber: company.buildingNumber || '',
          district: company.district || '',
          city: company.city || '',
          postalCode: company.postalCode || '',
          allowNegativeStock: Boolean(company.allowNegativeStock)
        });

        if (company.logoPath) {
          this.hasExistingLogo.set(true);
          this.settingsService.getCompanyLogo().subscribe({
            next: (blob) => {
              this.logoPreviewUrl.set(URL.createObjectURL(blob));
            },
            error: () => {
              this.hasExistingLogo.set(false);
            }
          });
        }
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      this.notification.error('Only PNG and JPEG images are allowed.');
      input.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      this.notification.error('Logo file size must not exceed 2 MB.');
      input.value = '';
      return;
    }

    this.selectedLogoFile = file;
    this.removeLogo.set(false);
    this.logoPreviewUrl.set(URL.createObjectURL(file));
    input.value = '';
  }

  onRemoveLogo(input?: HTMLInputElement): void {
    this.selectedLogoFile = null;
    this.removeLogo.set(true);
    this.logoPreviewUrl.set(null);
    if (input) input.value = '';
  }

  hasProfileChanges(): boolean {
    return this.form.dirty || this.selectedLogoFile !== null || this.removeLogo();
  }

  save(): void {
    if (this.form.invalid || this.saving() || !this.hasProfileChanges()) return;
    this.saving.set(true);
    this.saveSuccess.set(null);
    this.saveError.set(null);
    const val = this.form.getRawValue();

    const companyData: CompanyUpdateRequest = {
      legalName: val.legalName,
      legalNameAr: val.legalNameAr || undefined,
      trn: val.trn || undefined,
      countryCode: val.countryCode,
      baseCurrency: val.baseCurrency,
      fiscalYearStartMonth: Number(val.fiscalYearStartMonth),
      email: val.email || undefined,
      phone: val.phone || undefined,
      address: val.address || undefined,
      addressAr: val.addressAr || undefined,
      crNumber: val.crNumber || undefined,
      streetName: val.streetName || undefined,
      buildingNumber: val.buildingNumber || undefined,
      district: val.district || undefined,
      city: val.city || undefined,
      postalCode: val.postalCode || undefined,
      allowNegativeStock: Boolean(val.allowNegativeStock),
      isActive: true,
      removeLogo: this.removeLogo()
    };

    const formData = new FormData();
    formData.append(
      'data',
      new Blob([JSON.stringify(companyData)], { type: 'application/json' })
    );

    if (this.selectedLogoFile) {
      formData.append('logoFile', this.selectedLogoFile);
    }

    this.settingsService.updateCurrentCompany(formData).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.markAsPristine();
        this.saveSuccess.set('Company profile updated successfully.');
        this.notification.success('Company profile and logo saved successfully');
        setTimeout(() => this.saveSuccess.set(null), 5000);

        if (this.removeLogo()) {
          this.hasExistingLogo.set(false);
          this.removeLogo.set(false);
        } else if (this.selectedLogoFile) {
          this.hasExistingLogo.set(true);
          this.selectedLogoFile = null;
        }

        this.authService.reloadProfile().subscribe();
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message || 'Failed to update company profile.');
      }
    });
  }

  loadZatcaStatus(): void {
    this.settingsService.getZatcaStatus().subscribe({
      next: (status) => {
        this.zatcaStatus.set(status);
        if (status?.environment) {
          this.zatcaEnvironment.set(status.environment);
        }
      },
      error: () => {}
    });
  }

  isSwitchingZatcaEnv(): boolean {
    const status = this.zatcaStatus();
    return (
      this.authService.isSuperAdmin() &&
      !!(status?.complianceOnboarded || status?.productionOnboarded) &&
      status?.environment !== this.zatcaEnvironment()
    );
  }

  onboardZatca(): void {
    const otp = this.zatcaOtp().trim();
    if (!otp || this.onboarding()) return;

    const currentStatus = this.zatcaStatus();
    const targetEnv = this.authService.isSuperAdmin() ? this.zatcaEnvironment() : undefined;
    if (
      targetEnv &&
      (currentStatus?.complianceOnboarded || currentStatus?.productionOnboarded) &&
      currentStatus.environment !== targetEnv
    ) {
      const ok = window.confirm(
        `Switch ZATCA environment from ${currentStatus.environment} to ${targetEnv}? This will replace the current CSID/keys and reset the ICV/PIH chain.`
      );
      if (!ok) return;
    }

    this.onboarding.set(true);
    this.zatcaFeedback.set(null);
    this.zatcaError.set(null);

    this.settingsService.onboardZatca(otp, targetEnv).subscribe({
      next: (status) => {
        this.onboarding.set(false);
        this.zatcaStatus.set(status);
        this.zatcaOtp.set('');
        this.zatcaFeedback.set('Successfully onboarded with ZATCA (' + status.environment + ').');
        this.notification.success('ZATCA onboarding completed successfully');
      },
      error: (err) => {
        this.onboarding.set(false);
        const msg = err?.error?.message || 'ZATCA onboarding failed. Verify OTP and company TRN/address.';
        this.zatcaError.set(msg);
        this.notification.error(msg);
      }
    });
  }

  renewZatcaCsid(): void {
    const otp = this.zatcaOtp().trim();
    if (!otp || this.renewing()) return;
    this.renewing.set(true);
    this.zatcaFeedback.set(null);
    this.zatcaError.set(null);

    this.settingsService.renewZatcaCsid(otp).subscribe({
      next: (status) => {
        this.renewing.set(false);
        this.zatcaStatus.set(status);
        this.zatcaOtp.set('');
        this.zatcaFeedback.set('Production CSID renewed successfully without resetting ICV/PIH.');
        this.notification.success('ZATCA Production CSID renewed');
      },
      error: (err) => {
        this.renewing.set(false);
        const msg = err?.error?.message || 'ZATCA CSID renewal failed. Verify OTP.';
        this.zatcaError.set(msg);
        this.notification.error(msg);
      }
    });
  }
}
