import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { Account } from '../../../core/models/account.model';
import { Customer, CustomerRequest } from '../../../core/models/customer.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { AccountService } from '../../../features/accounting/services/account.service';
import { CustomerService } from '../../../features/sales/services/customer.service';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

@Component({
  selector: 'app-quick-customer-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SearchableSelectComponent, TranslatePipe],
  template: `
    <div class="qc-backdrop" *ngIf="open" (click)="onClose()">
      <div class="qc-dialog" (click)="$event.stopPropagation()">
        <div class="qc-header">
          <h3>➕ {{ 'sales.addNewCustomer' | translate }}</h3>
          <button type="button" class="qc-close" (click)="onClose()">&times;</button>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="qc-body">
            <div *ngIf="errorMessage()" class="qc-error">{{ errorMessage() }}</div>

            <div class="qc-grid qc-grid-code">
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.customerCode' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="code" class="qc-input" placeholder="e.g. CUST-001" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.customerLegalName' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="name" maxlength="40" class="qc-input" placeholder="e.g. Emirates Industrial Supplies LLC" />
              </div>
            </div>

            <div class="qc-grid qc-grid-3">
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.trn' | translate }}</label>
                <input type="text" formControlName="trn" class="qc-input" [placeholder]="'purchases.trnPlaceholder15' | translate" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'common.currency' | translate }} <span class="req">*</span></label>
                <select formControlName="currencyCode" class="qc-input">
                  <option *ngFor="let cur of currencies" [value]="cur">{{ cur }}</option>
                </select>
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.country' | translate }} <span class="req">*</span></label>
                <select formControlName="countryCode" class="qc-input">
                  <option value="AE">United Arab Emirates (AE)</option>
                  <option value="SA">Saudi Arabia (SA)</option>
                  <option value="QA">Qatar (QA)</option>
                  <option value="OM">Oman (OM)</option>
                  <option value="US">United States (US)</option>
                  <option value="GB">United Kingdom (GB)</option>
                </select>
              </div>
            </div>

            <div class="qc-grid">
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.emailAddress' | translate }}</label>
                <input type="email" formControlName="email" class="qc-input" placeholder="billing@customer.com" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.phoneNumber' | translate }}</label>
                <input type="text" formControlName="phone" class="qc-input" placeholder="+966 5x xxx xxxx" />
              </div>
            </div>

            <div class="qc-field">
              <label class="qc-label">{{ 'sales.billingAddress' | translate }}</label>
              <textarea formControlName="billingAddress" rows="2" class="qc-input" [placeholder]="'purchases.vendorAddressPlaceholder' | translate"></textarea>
            </div>

            <div class="qc-grid qc-grid-3">
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.streetName' | translate }}</label>
                <input type="text" formControlName="streetName" class="qc-input" [placeholder]="'settings.streetName' | translate" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.buildingNumber' | translate }}</label>
                <input type="text" formControlName="buildingNumber" class="qc-input" placeholder="1234" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.district' | translate }}</label>
                <input type="text" formControlName="district" class="qc-input" [placeholder]="'settings.district' | translate" />
              </div>
            </div>

            <div class="qc-grid">
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.city' | translate }}</label>
                <input type="text" formControlName="city" class="qc-input" placeholder="Riyadh" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'settings.postalCode' | translate }}</label>
                <input type="text" formControlName="postalCode" class="qc-input" placeholder="12345" />
              </div>
            </div>

            <div class="qc-grid qc-grid-3">
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.paymentTermsDaysLabel' | translate }} <span class="req">*</span></label>
                <input type="number" formControlName="paymentTermsDays" class="qc-input" min="0" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.creditLimit' | translate }} ({{ form.get('currencyCode')?.value || baseCurrency() }})</label>
                <input type="number" formControlName="creditLimit" class="qc-input" min="0" />
              </div>
              <div class="qc-field">
                <label class="qc-label">{{ 'sales.arGlAccount' | translate }} <span class="req">*</span></label>
                <app-searchable-select
                  formControlName="arAccountId"
                  [options]="assetAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  [placeholder]="'sales.selectArAccount' | translate"
                  [searchPlaceholder]="'sales.searchByCodeOrName' | translate"
                  [clearable]="false"
                />
              </div>
            </div>

            <label class="qc-check">
              <input type="checkbox" formControlName="isActive" />
              <span>{{ 'sales.customerActiveInvoicingLabel' | translate }}</span>
            </label>
          </div>

          <div class="qc-footer">
            <button type="button" class="btn btn-outline" (click)="onClose()" [disabled]="saving()">{{ 'common.cancel' | translate }}</button>
            <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving()">
              {{ (saving() ? 'common.saving' : 'sales.saveSelectCustomer') | translate }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .qc-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1050;
      padding: 1rem;
    }
    .qc-dialog {
      background: #fff;
      border-radius: 12px;
      width: 100%;
      max-width: 760px;
      box-shadow: 0 20px 40px rgba(15, 23, 42, 0.22);
      overflow: hidden;
    }
    .qc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      border-bottom: 1px solid #e2e8f0;
    }
    .qc-header h3 { margin: 0; font-size: 1.05rem; color: #0f172a; }
    .qc-close {
      background: none;
      border: none;
      font-size: 1.5rem;
      line-height: 1;
      color: #64748b;
      cursor: pointer;
    }
    .qc-body {
      padding: 1.25rem;
      max-height: 75vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .qc-error {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 0.65rem 0.85rem;
      font-size: 0.84rem;
    }
    .qc-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.85rem;
    }
    .qc-grid-code { grid-template-columns: 1fr 2fr; }
    .qc-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    @media (max-width: 680px) {
      .qc-grid, .qc-grid-code, .qc-grid-3 { grid-template-columns: 1fr; }
    }
    .qc-field { display: flex; flex-direction: column; gap: 0.3rem; }
    .qc-label { font-size: 0.8rem; font-weight: 600; color: #334155; }
    .req { color: #dc2626; }
    .qc-input {
      padding: 0.5rem 0.7rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.875rem;
      color: #0f172a;
      background: #fff;
      font-family: inherit;
    }
    .qc-check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.85rem;
      color: #334155;
      cursor: pointer;
    }
    .qc-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
      padding: 0.85rem 1.25rem;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }
  `]
})
export class QuickCustomerModalComponent implements OnChanges {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private customerService = inject(CustomerService);
  private accountService = inject(AccountService);
  private notificationService = inject(NotificationService);

  @Input() open = false;
  @Input() initialName = '';
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<Customer>();

  baseCurrency = this.authService.baseCurrency;
  assetAccounts = signal<Account[]>([]);
  saving = signal(false);
  errorMessage = signal<string | null>(null);
  private accountsLoaded = false;

  form: FormGroup = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(20)]],
    name: ['', [Validators.required, Validators.maxLength(40)]],
    trn: ['', [Validators.pattern(/^$|^\d{15}$/)]],
    currencyCode: [this.authService.baseCurrency(), [Validators.required, Validators.maxLength(3)]],
    countryCode: [this.authService.currentCompany()?.countryCode || 'SA', [Validators.required, Validators.maxLength(2)]],
    email: ['', [Validators.email]],
    phone: [''],
    billingAddress: [''],
    streetName: [''],
    buildingNumber: [''],
    district: [''],
    city: [''],
    postalCode: [''],
    paymentTermsDays: [30, [Validators.required, Validators.min(0)]],
    creditLimit: [50000, [Validators.min(0)]],
    arAccountId: [null as number | null, [Validators.required]],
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
      this.applyDefaultArAccount();
      return;
    }
    this.accountService.getAccounts(0, 500).subscribe({
      next: res => {
        const assets = (res.content || []).filter(a => !a.isGroup && a.accountType === 'ASSET');
        this.assetAccounts.set(assets);
        this.accountsLoaded = true;
        this.applyDefaultArAccount();
      }
    });
  }

  private applyDefaultArAccount(): void {
    if (this.form.get('arAccountId')?.value) return;
    const arAcc = this.assetAccounts().find(
      a => a.code === '1200' || a.name.toLowerCase().includes('receivable')
    );
    if (arAcc) {
      this.form.patchValue({ arAccountId: arAcc.id });
    }
  }

  private resetForm(): void {
    const arAcc = this.assetAccounts().find(
      a => a.code === '1200' || a.name.toLowerCase().includes('receivable')
    );
    this.form.reset({
      code: '',
      name: (this.initialName || '').trim(),
      trn: '',
      currencyCode: this.authService.baseCurrency(),
      countryCode: this.authService.currentCompany()?.countryCode || 'SA',
      email: '',
      phone: '',
      billingAddress: '',
      streetName: '',
      buildingNumber: '',
      district: '',
      city: '',
      postalCode: '',
      paymentTermsDays: 30,
      creditLimit: 50000,
      arAccountId: arAcc ? arAcc.id : null,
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
    const payload: CustomerRequest = {
      code: v.code.trim(),
      name: v.name.trim(),
      trn: v.trn?.trim() || undefined,
      currencyCode: v.currencyCode,
      countryCode: v.countryCode || 'SA',
      email: v.email?.trim() || undefined,
      phone: v.phone?.trim() || undefined,
      billingAddress: v.billingAddress?.trim() || undefined,
      streetName: v.streetName?.trim() || undefined,
      buildingNumber: v.buildingNumber?.trim() || undefined,
      district: v.district?.trim() || undefined,
      city: v.city?.trim() || undefined,
      postalCode: v.postalCode?.trim() || undefined,
      paymentTermsDays: Number(v.paymentTermsDays ?? 30),
      creditLimit: v.creditLimit !== null && v.creditLimit !== undefined ? Number(v.creditLimit) : undefined,
      arAccountId: Number(v.arAccountId),
      isActive: v.isActive !== false
    };

    this.customerService.createCustomer(payload).subscribe({
      next: customer => {
        this.saving.set(false);
        this.notificationService.success(`Customer "${customer.name}" created and selected`);
        this.created.emit(customer);
        this.closed.emit();
      },
      error: err => {
        this.saving.set(false);
        this.errorMessage.set(err?.error?.message || 'Failed to create customer. Check code uniqueness or TRN format.');
      }
    });
  }
}
