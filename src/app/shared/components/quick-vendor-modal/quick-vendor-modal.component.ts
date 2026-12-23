import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { Account } from '../../../core/models/account.model';
import { Vendor, VendorRequest } from '../../../core/models/vendor.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { AccountService } from '../../../features/accounting/services/account.service';
import { VendorService } from '../../../features/purchases/services/vendor.service';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

@Component({
  selector: 'app-quick-vendor-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SearchableSelectComponent, TranslatePipe],
  template: `
    <div class="qv-backdrop" *ngIf="open" (click)="onClose()">
      <div class="qv-dialog" (click)="$event.stopPropagation()">
        <div class="qv-header">
          <h3>➕ {{ 'purchases.createNewVendor' | translate }}</h3>
          <button type="button" class="qv-close" (click)="onClose()">&times;</button>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="qv-body">
            <div *ngIf="errorMessage()" class="qv-error">{{ errorMessage() }}</div>

            <div class="qv-grid qv-grid-code">
              <div class="qv-field">
                <label class="qv-label">{{ 'purchases.vendorCode' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="code" class="qv-input" placeholder="e.g. VEND-001" />
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'purchases.vendorLegalName' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="name" class="qv-input" [placeholder]="'purchases.vendorNamePlaceholder' | translate" />
              </div>
            </div>

            <div class="qv-grid">
              <div class="qv-field">
                <label class="qv-label">{{ 'purchases.trn' | translate }}</label>
                <input type="text" formControlName="trn" class="qv-input" [placeholder]="'purchases.trnPlaceholder15' | translate" />
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'purchases.bankIban' | translate }}</label>
                <input type="text" formControlName="bankIban" class="qv-input" placeholder="e.g. SA0380000000608010167519" />
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'settings.emailAddress' | translate }}</label>
                <input type="email" formControlName="email" class="qv-input" placeholder="accounts@vendor.com" />
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'settings.phoneNumber' | translate }}</label>
                <input type="text" formControlName="phone" class="qv-input" placeholder="+966 5x xxx xxxx" />
              </div>
            </div>

            <div class="qv-field">
              <label class="qv-label">{{ 'common.address' | translate }}</label>
              <textarea formControlName="address" rows="2" class="qv-input" [placeholder]="'purchases.vendorAddressPlaceholder' | translate"></textarea>
            </div>

            <div class="qv-grid qv-grid-3">
              <div class="qv-field">
                <label class="qv-label">{{ 'common.currency' | translate }} <span class="req">*</span></label>
                <select formControlName="currencyCode" class="qv-input">
                  <option *ngFor="let cur of currencies" [value]="cur">{{ cur }}</option>
                </select>
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'sales.paymentTermsDaysLabel' | translate }} <span class="req">*</span></label>
                <input type="number" formControlName="paymentTermsDays" class="qv-input" min="0" />
              </div>
              <div class="qv-field">
                <label class="qv-label">{{ 'purchases.apGlAccount' | translate }} <span class="req">*</span></label>
                <app-searchable-select
                  formControlName="apAccountId"
                  [options]="liabilityAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  [placeholder]="'purchases.selectApAccount' | translate"
                  [searchPlaceholder]="'sales.searchByCodeOrName' | translate"
                  [clearable]="false"
                />
              </div>
            </div>

            <label class="qv-check">
              <input type="checkbox" formControlName="isActive" />
              <span>{{ 'purchases.vendorActiveLabel' | translate }}</span>
            </label>
          </div>

          <div class="qv-footer">
            <button type="button" class="btn btn-outline" (click)="onClose()" [disabled]="saving()">{{ 'common.cancel' | translate }}</button>
            <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving()">
              {{ (saving() ? 'common.saving' : 'purchases.saveSelectVendor') | translate }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .qv-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1050;
      padding: 1rem;
    }
    .qv-dialog {
      background: #fff;
      border-radius: 12px;
      width: 100%;
      max-width: 720px;
      box-shadow: 0 20px 40px rgba(15, 23, 42, 0.22);
      overflow: hidden;
    }
    .qv-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      border-bottom: 1px solid #e2e8f0;
    }
    .qv-header h3 { margin: 0; font-size: 1.05rem; color: #0f172a; }
    .qv-close {
      background: none;
      border: none;
      font-size: 1.5rem;
      line-height: 1;
      color: #64748b;
      cursor: pointer;
    }
    .qv-body {
      padding: 1.25rem;
      max-height: 75vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .qv-error {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 0.65rem 0.85rem;
      font-size: 0.84rem;
    }
    .qv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.85rem;
    }
    .qv-grid-code { grid-template-columns: 1fr 2fr; }
    .qv-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    @media (max-width: 640px) {
      .qv-grid, .qv-grid-code, .qv-grid-3 { grid-template-columns: 1fr; }
    }
    .qv-field { display: flex; flex-direction: column; gap: 0.3rem; }
    .qv-label { font-size: 0.8rem; font-weight: 600; color: #334155; }
    .req { color: #dc2626; }
    .qv-input {
      padding: 0.5rem 0.7rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.875rem;
      color: #0f172a;
      background: #fff;
      font-family: inherit;
    }
    .qv-check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.85rem;
      color: #334155;
      cursor: pointer;
    }
    .qv-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
      padding: 0.85rem 1.25rem;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }
  `]
})
export class QuickVendorModalComponent implements OnChanges {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private vendorService = inject(VendorService);
  private accountService = inject(AccountService);
  private notificationService = inject(NotificationService);

  @Input() open = false;
  @Input() initialName = '';
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<Vendor>();

  liabilityAccounts = signal<Account[]>([]);
  saving = signal(false);
  errorMessage = signal<string | null>(null);
  private accountsLoaded = false;

  form: FormGroup = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(20)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    trn: ['', [Validators.maxLength(50)]],
    bankIban: ['', [Validators.maxLength(50)]],
    email: ['', [Validators.email]],
    phone: [''],
    address: [''],
    currencyCode: [this.authService.baseCurrency(), [Validators.required, Validators.maxLength(3)]],
    paymentTermsDays: [30, [Validators.required, Validators.min(0)]],
    apAccountId: [null as number | null, [Validators.required]],
    isActive: [true]
  });

  get currencies(): string[] {
    const base = this.authService.baseCurrency();
    const list = ['SAR', 'AED', 'USD', 'EUR', 'GBP'];
    return list.includes(base) ? list : [base, ...list];
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && this.open) {
      this.errorMessage.set(null);
      this.resetForm();
      this.ensureAccountsLoaded();
    }
  }

  private ensureAccountsLoaded(): void {
    if (this.accountsLoaded) {
      this.applyDefaultApAccount();
      return;
    }
    this.accountService.getAccounts(0, 500).subscribe({
      next: res => {
        const liabilities = (res.content || []).filter(a => !a.isGroup && a.accountType === 'LIABILITY');
        this.liabilityAccounts.set(liabilities);
        this.accountsLoaded = true;
        this.applyDefaultApAccount();
      }
    });
  }

  private applyDefaultApAccount(): void {
    if (this.form.get('apAccountId')?.value) return;
    const apAcc = this.liabilityAccounts().find(
      a => a.code === '2100' || a.name.toLowerCase().includes('payable')
    );
    if (apAcc) {
      this.form.patchValue({ apAccountId: apAcc.id });
    }
  }

  private resetForm(): void {
    const apAcc = this.liabilityAccounts().find(
      a => a.code === '2100' || a.name.toLowerCase().includes('payable')
    );
    this.form.reset({
      code: '',
      name: (this.initialName || '').trim(),
      trn: '',
      bankIban: '',
      email: '',
      phone: '',
      address: '',
      currencyCode: this.authService.baseCurrency(),
      paymentTermsDays: 30,
      apAccountId: apAcc ? apAcc.id : null,
      isActive: true
    });
  }

  onClose(): void {
    if (this.saving()) return;
    this.closed.emit();
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    const payload: VendorRequest = {
      code: v.code.trim(),
      name: v.name.trim(),
      trn: v.trn?.trim() || undefined,
      bankIban: v.bankIban?.trim() || undefined,
      email: v.email?.trim() || undefined,
      phone: v.phone?.trim() || undefined,
      address: v.address?.trim() || undefined,
      currencyCode: v.currencyCode,
      paymentTermsDays: Number(v.paymentTermsDays ?? 30),
      apAccountId: Number(v.apAccountId),
      isActive: v.isActive !== false
    };

    this.vendorService.createVendor(payload).subscribe({
      next: vendor => {
        this.saving.set(false);
        this.notificationService.success(`Vendor "${vendor.name}" created and selected`);
        this.created.emit(vendor);
        this.closed.emit();
      },
      error: err => {
        this.saving.set(false);
        this.errorMessage.set(err?.error?.message || 'Failed to create vendor. Check code uniqueness.');
      }
    });
  }
}
