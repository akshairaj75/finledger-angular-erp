import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { Account } from '../../../core/models/account.model';
import { CostingMethod, Item, ItemCategory, ItemRequest, ItemType } from '../../../core/models/inventory.model';
import { TaxRate } from '../../../core/models/tax-rate.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { AccountService } from '../../../features/accounting/services/account.service';
import { InventoryService } from '../../../features/inventory/services/inventory.service';
import { SettingsService } from '../../../features/settings/services/settings.service';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

@Component({
  selector: 'app-quick-item-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SearchableSelectComponent, TranslatePipe],
  template: `
    <div class="qi-backdrop" *ngIf="open" (click)="onClose()">
      <div class="qi-dialog" (click)="$event.stopPropagation()">
        <div class="qi-header">
          <h3>➕ {{ 'purchases.createNewItem' | translate }}</h3>
          <button type="button" class="qi-close" (click)="onClose()">&times;</button>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="qi-body">
            <div *ngIf="errorMessage()" class="qi-error">{{ errorMessage() }}</div>

            <div class="qi-grid qi-grid-3">
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.sku' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="sku" class="qi-input" placeholder="e.g. ITEM-001" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.barcode' | translate }}</label>
                <input type="text" formControlName="barcode" class="qi-input" placeholder="EAN / UPC" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'common.category' | translate }}</label>
                <app-searchable-select
                  formControlName="categoryId"
                  [options]="categories()"
                  valueKey="id"
                  labelKey="name"
                  [placeholder]="'purchases.uncategorized' | translate"
                  [nullOptionLabel]="'purchases.uncategorizedOption' | translate"
                  [searchPlaceholder]="'purchases.searchCategory' | translate"
                />
              </div>
            </div>

            <div class="qi-grid qi-grid-3">
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.itemName' | translate }} <span class="req">*</span></label>
                <input type="text" formControlName="name" class="qi-input" placeholder="e.g. Dell XPS 15 32GB RAM" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.arabicName' | translate }} <span class="req">*</span></label>
                <input type="text" dir="rtl" formControlName="nameAr" class="qi-input" placeholder="مثال: لابتوب ديل" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.unit' | translate }} <span class="req">*</span></label>
                <select formControlName="unit" class="qi-input">
                  <option *ngFor="let u of units" [value]="u">{{ u }}</option>
                </select>
              </div>
            </div>

            <div class="qi-grid qi-grid-3">
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.itemType' | translate }} <span class="req">*</span></label>
                <select formControlName="itemType" class="qi-input">
                  <option *ngFor="let t of itemTypes" [value]="t.value">{{ t.label }}</option>
                </select>
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.costingMethod' | translate }} <span class="req">*</span></label>
                <select formControlName="costingMethod" class="qi-input">
                  <option *ngFor="let m of costingMethods" [value]="m.value">{{ m.label }}</option>
                </select>
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.defaultTaxRate' | translate }}</label>
                <select formControlName="taxRateId" class="qi-input">
                  <option [ngValue]="null">{{ 'purchases.standardDefault' | translate }}</option>
                  <option *ngFor="let r of taxRates()" [ngValue]="r.id">{{ r.name }} ({{ r.rate }}%)</option>
                </select>
              </div>
            </div>

            <div class="qi-grid qi-grid-4">
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.costPrice' | translate }} ({{ baseCurrency() }}) <span class="req">*</span></label>
                <input type="number" step="0.01" formControlName="purchasePrice" class="qi-input" min="0" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.sellingPrice' | translate }} ({{ baseCurrency() }}) <span class="req">*</span></label>
                <input type="number" step="0.01" formControlName="salesPrice" class="qi-input" min="0" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.reorderLevel' | translate }}</label>
                <input type="number" formControlName="reorderLevel" class="qi-input" min="0" />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.reorderQty' | translate }}</label>
                <input type="number" formControlName="reorderQty" class="qi-input" min="0" />
              </div>
            </div>

            <div class="qi-grid qi-grid-3">
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.inventoryAssetAccount' | translate }}</label>
                <app-searchable-select
                  formControlName="inventoryAccountId"
                  [options]="inventoryAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  [placeholder]="'purchases.selectInventoryGl' | translate"
                  [searchPlaceholder]="'sales.searchByCodeOrName' | translate"
                  [clearable]="true"
                />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.cogsAccount' | translate }}</label>
                <app-searchable-select
                  formControlName="cogsAccountId"
                  [options]="cogsAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  [placeholder]="'purchases.selectCogsGl' | translate"
                  [searchPlaceholder]="'sales.searchByCodeOrName' | translate"
                  [clearable]="true"
                />
              </div>
              <div class="qi-field">
                <label class="qi-label">{{ 'purchases.incomeSalesAccount' | translate }}</label>
                <app-searchable-select
                  formControlName="incomeAccountId"
                  [options]="incomeAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  [placeholder]="'purchases.selectIncomeGl' | translate"
                  [searchPlaceholder]="'sales.searchByCodeOrName' | translate"
                  [clearable]="true"
                />
              </div>
            </div>

            <label class="qi-check">
              <input type="checkbox" formControlName="isActive" />
              <span>{{ 'purchases.itemActiveCatalog' | translate }}</span>
            </label>
          </div>

          <div class="qi-footer">
            <button type="button" class="btn btn-outline" (click)="onClose()" [disabled]="saving()">{{ 'common.cancel' | translate }}</button>
            <button type="submit" class="btn btn-primary" [disabled]="form.invalid || saving()">
              {{ (saving() ? 'common.saving' : 'purchases.saveSelectItem') | translate }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .qi-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1050;
      padding: 1rem;
    }
    .qi-dialog {
      background: #fff;
      border-radius: 12px;
      width: 100%;
      max-width: 820px;
      box-shadow: 0 20px 40px rgba(15, 23, 42, 0.22);
      overflow: hidden;
    }
    .qi-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      border-bottom: 1px solid #e2e8f0;
    }
    .qi-header h3 { margin: 0; font-size: 1.05rem; color: #0f172a; }
    .qi-close {
      background: none;
      border: none;
      font-size: 1.5rem;
      line-height: 1;
      color: #64748b;
      cursor: pointer;
    }
    .qi-body {
      padding: 1.25rem;
      max-height: 75vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .qi-error {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 0.65rem 0.85rem;
      font-size: 0.84rem;
    }
    .qi-grid { display: grid; gap: 0.85rem; }
    .qi-grid-name { grid-template-columns: 2fr 1fr; }
    .qi-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .qi-grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    @media (max-width: 720px) {
      .qi-grid-name, .qi-grid-3, .qi-grid-4 { grid-template-columns: 1fr; }
    }
    .qi-field { display: flex; flex-direction: column; gap: 0.3rem; }
    .qi-label { font-size: 0.8rem; font-weight: 600; color: #334155; }
    .req { color: #dc2626; }
    .qi-input {
      padding: 0.5rem 0.7rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.875rem;
      color: #0f172a;
      background: #fff;
      font-family: inherit;
    }
    .qi-check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.85rem;
      color: #334155;
      cursor: pointer;
    }
    .qi-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
      padding: 0.85rem 1.25rem;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }
  `]
})
export class QuickItemModalComponent implements OnChanges {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private inventoryService = inject(InventoryService);
  private accountService = inject(AccountService);
  private settingsService = inject(SettingsService);
  private notificationService = inject(NotificationService);

  @Input() open = false;
  @Input() initialName = '';
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<Item>();

  baseCurrency = this.authService.baseCurrency;
  categories = signal<ItemCategory[]>([]);
  taxRates = signal<TaxRate[]>([]);
  inventoryAccounts = signal<Account[]>([]);
  cogsAccounts = signal<Account[]>([]);
  incomeAccounts = signal<Account[]>([]);
  saving = signal(false);
  errorMessage = signal<string | null>(null);
  private catalogsLoaded = false;

  readonly itemTypes: { value: ItemType; label: string }[] = [
    { value: 'INVENTORY', label: 'Inventory (Stocked Item)' },
    { value: 'NON_INVENTORY', label: 'Non-Inventory Consumable' },
    { value: 'SERVICE', label: 'Service / Labor' }
  ];

  readonly costingMethods: { value: CostingMethod; label: string }[] = [
    { value: 'WEIGHTED_AVERAGE', label: 'Weighted Average Costing' },
    { value: 'FIFO', label: 'First-In, First-Out (FIFO)' }
  ];

  readonly units = ['PCS', 'KG', 'BOX', 'MTR', 'LTR', 'SET', 'HR'];

  form: FormGroup = this.fb.group({
    sku: ['', [Validators.required, Validators.maxLength(50)]],
    barcode: [''],
    categoryId: [null as number | null],
    name: ['', [Validators.required, Validators.maxLength(150)]],
    nameAr: ['', [Validators.required, Validators.maxLength(150)]],
    unit: ['PCS', Validators.required],
    itemType: ['INVENTORY' as ItemType, Validators.required],
    costingMethod: ['WEIGHTED_AVERAGE' as CostingMethod, Validators.required],
    isActive: [true],
    purchasePrice: [0, [Validators.required, Validators.min(0)]],
    salesPrice: [0, [Validators.required, Validators.min(0)]],
    taxRateId: [null as number | null],
    reorderLevel: [0, [Validators.min(0)]],
    reorderQty: [0, [Validators.min(0)]],
    inventoryAccountId: [null as number | null],
    cogsAccountId: [null as number | null],
    incomeAccountId: [null as number | null]
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['open'] && this.open) {
      this.errorMessage.set(null);
      this.resetForm();
      this.ensureCatalogsLoaded();
    }
  }

  private ensureCatalogsLoaded(): void {
    if (this.catalogsLoaded) {
      this.applyDefaultAccounts();
      return;
    }
    this.inventoryService.getCategories().subscribe({
      next: cats => this.categories.set(cats || [])
    });
    this.settingsService.getTaxRates().subscribe({
      next: rates => {
        const list = rates || [];
        this.taxRates.set(list);
        if (!this.form.get('taxRateId')?.value && list.length) {
          const defRate = list.find(r => r.code === 'VAT15' || r.rate === 15) || list[0];
          if (defRate) this.form.patchValue({ taxRateId: defRate.id });
        }
      }
    });
    this.accountService.getAccounts(0, 500).subscribe({
      next: res => {
        const list = (res.content || []).filter(a => !a.isGroup);
        this.inventoryAccounts.set(list.filter(a => a.accountType === 'ASSET'));
        this.cogsAccounts.set(list.filter(a => a.accountType === 'EXPENSE'));
        this.incomeAccounts.set(list.filter(a => a.accountType === 'INCOME'));
        this.catalogsLoaded = true;
        this.applyDefaultAccounts();
      }
    });
  }

  private applyDefaultAccounts(): void {
    if (!this.form.get('taxRateId')?.value && this.taxRates().length) {
      const defRate = this.taxRates().find(r => r.code === 'VAT15' || r.rate === 15) || this.taxRates()[0];
      if (defRate) this.form.patchValue({ taxRateId: defRate.id });
    }
    if (!this.form.get('inventoryAccountId')?.value) {
      const inv = this.inventoryAccounts().find(a => a.code === '1400' || a.name.toLowerCase().includes('inventory'));
      if (inv) this.form.patchValue({ inventoryAccountId: inv.id });
    }
    if (!this.form.get('cogsAccountId')?.value) {
      const cogs = this.cogsAccounts().find(a => a.code === '5100' || a.name.toLowerCase().includes('cost of goods'));
      if (cogs) this.form.patchValue({ cogsAccountId: cogs.id });
    }
    if (!this.form.get('incomeAccountId')?.value) {
      const inc = this.incomeAccounts().find(a => a.code === '4100' || a.name.toLowerCase().includes('sales'));
      if (inc) this.form.patchValue({ incomeAccountId: inc.id });
    }
  }

  private resetForm(): void {
    this.form.reset({
      sku: '',
      barcode: '',
      categoryId: null,
      name: (this.initialName || '').trim(),
      nameAr: '',
      unit: 'PCS',
      itemType: 'INVENTORY',
      costingMethod: 'WEIGHTED_AVERAGE',
      isActive: true,
      purchasePrice: 0,
      salesPrice: 0,
      taxRateId: null,
      reorderLevel: 0,
      reorderQty: 0,
      inventoryAccountId: null,
      cogsAccountId: null,
      incomeAccountId: null
    });
    if (this.catalogsLoaded) {
      this.applyDefaultAccounts();
    }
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
    const payload: ItemRequest = {
      sku: v.sku.trim(),
      barcode: v.barcode?.trim() || undefined,
      categoryId: v.categoryId ? Number(v.categoryId) : undefined,
      name: v.name.trim(),
      nameAr: v.nameAr.trim(),
      unit: v.unit,
      itemType: v.itemType,
      costingMethod: v.costingMethod,
      isActive: v.isActive !== false,
      purchasePrice: Number(v.purchasePrice ?? 0),
      salesPrice: Number(v.salesPrice ?? 0),
      taxRateId: v.taxRateId ? Number(v.taxRateId) : undefined,
      reorderLevel: Number(v.reorderLevel ?? 0),
      reorderQty: Number(v.reorderQty ?? 0),
      inventoryAccountId: v.inventoryAccountId ? Number(v.inventoryAccountId) : undefined,
      cogsAccountId: v.cogsAccountId ? Number(v.cogsAccountId) : undefined,
      incomeAccountId: v.incomeAccountId ? Number(v.incomeAccountId) : undefined
    };

    this.inventoryService.createItem(payload).subscribe({
      next: item => {
        this.saving.set(false);
        this.notificationService.success(`Item "${item.name}" created and selected`);
        this.created.emit(item);
        this.closed.emit();
      },
      error: err => {
        this.saving.set(false);
        this.errorMessage.set(err?.error?.message || 'Failed to create item. Check SKU uniqueness.');
      }
    });
  }
}
