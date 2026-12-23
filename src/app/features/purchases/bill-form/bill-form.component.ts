import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Account } from '../../../core/models/account.model';
import { Bill, BillDocType, BillLineRequest, BillRequest, ReturnableBillLine } from '../../../core/models/bill.model';
import { Item, Warehouse } from '../../../core/models/inventory.model';
import { TaxRate } from '../../../core/models/tax-rate.model';
import { Vendor } from '../../../core/models/vendor.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { QuickVendorModalComponent } from '../../../shared/components/quick-vendor-modal/quick-vendor-modal.component';
import { QuickItemModalComponent } from '../../../shared/components/quick-item-modal/quick-item-modal.component';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { applyServerFieldErrors, clearServerFieldErrors } from '../../../core/utils/api-error.util';
import { AccountService } from '../../accounting/services/account.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import { TaxRateService } from '../../sales/services/tax-rate.service';
import { InvoiceCalculationSummary, LineCalculationResult, LineTotalsCalculator } from '../../sales/validators/line-totals.calculator';
import { BillService } from '../services/bill.service';
import { VendorService } from '../services/vendor.service';

@Component({
  selector: 'app-bill-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, TranslatePipe, SearchableSelectComponent, QuickVendorModalComponent, QuickItemModalComponent],
  templateUrl: './bill-form.component.html',
  styleUrls: ['./bill-form.component.css']
})
export class BillFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private vendorService = inject(VendorService);
  private billService = inject(BillService);
  private taxRateService = inject(TaxRateService);
  private accountService = inject(AccountService);
  private inventoryService = inject(InventoryService);
  private notificationService = inject(NotificationService);

  billForm!: FormGroup;

  vendors = signal<Vendor[]>([]);
  selectedVendor = signal<Vendor | null>(null);
  showQuickVendorModal = signal(false);
  quickVendorInitialName = signal('');
  showQuickItemModal = signal(false);
  quickItemInitialName = signal('');
  quickItemLineIndex = signal<number | null>(null);
  taxRates = signal<TaxRate[]>([]);
  accounts = signal<Account[]>([]);
  warehouses = signal<Warehouse[]>([]);
  catalogItems = signal<Item[]>([]);
  stockBalances = signal<Map<string, number>>(new Map());

  loadingData = signal(true);
  saving = signal(false);

  // Purchase Return / Debit Note linkage
  originalBill = signal<Bill | null>(null);
  returnableLineMeta = signal<Map<number, ReturnableBillLine>>(new Map());

  totals = signal<InvoiceCalculationSummary>({
    subtotal: 0,
    discountTotal: 0,
    taxTotal: 0,
    total: 0
  });

  ngOnInit(): void {
    this.initForm();
    this.loadDependencies();
    const debitNoteFor = this.route.snapshot.queryParamMap.get('debitNoteFor');
    if (debitNoteFor && !Number.isNaN(Number(debitNoteFor))) {
      this.loadOriginalBillForReturn(Number(debitNoteFor));
    }
  }

  private initForm(): void {
    const today = new Date().toISOString().substring(0, 10);
    const defaultDueDate = this.calculateDueDateFromDate(today, 30);

    this.billForm = this.fb.group({
      docType: ['BILL' as BillDocType, [Validators.required]],
      vendorId: [null, [Validators.required]],
      vendorInvoiceNo: ['', [Validators.required]],
      warehouseId: [null],
      billDate: [today, [Validators.required]],
      paymentTermsDays: [30, [Validators.required, Validators.min(0)]],
      dueDate: [defaultDueDate, [Validators.required]],
      currencyCode: [this.baseCurrency(), [Validators.required]],
      exchangeRate: [1.0, [Validators.required, Validators.min(0.000001)]],
      notes: ['Supplier bill received and verified for payment.'],
      returnReason: [''],
      returnInventory: [true],
      lines: this.fb.array([])
    });

    this.billForm.get('warehouseId')?.valueChanges.subscribe(() => {
      this.refreshAllLineStock();
    });

    // Add first line by default
    this.addLine();

    // Recalculate totals on value change
    this.billForm.valueChanges.subscribe(() => {
      this.recalculateAllTotals();
    });
  }

  get linesArray(): FormArray {
    return this.billForm.get('lines') as FormArray;
  }

  private loadDependencies(): void {
    this.loadingData.set(true);

    // Load vendors
    this.vendorService.getVendors({ page: 0, size: 200, isActive: true }).subscribe({
      next: page => {
        this.vendors.set(page.content);
      }
    });

    // Load tax rates
    this.taxRateService.getTaxRates().subscribe({
      next: rates => {
        this.taxRates.set(rates);
        this.recalculateAllTotals();
      }
    });

    // Load billable purchase/expense/inventory accounts (exclude groups, INCOME, EQUITY, cash/bank, and control accounts)
    this.accountService.getAccounts(0, 500).subscribe({
      next: page => {
        const excludedCodes = new Set(['1110', '1120', '1200', '1400', '2100', '2150', '2200']);
        const postable = (page.content || []).filter(a => !a.isGroup && a.isActive !== false);
        const billAccounts = postable.filter(
          a => a.accountType !== 'INCOME' && a.accountType !== 'EQUITY' && !excludedCodes.has(a.code)
        );
        this.accounts.set(billAccounts.length > 0 ? billAccounts : postable);
      }
    });

    // Load warehouses
    this.inventoryService.getWarehouses().subscribe({
      next: whs => {
        this.warehouses.set(whs);
        const defaultWh = whs.find(w => w.isDefault) || (whs.length > 0 ? whs[0] : null);
        if (defaultWh) {
          this.billForm.patchValue({ warehouseId: defaultWh.id });
        }
      }
    });

    // Load inventory catalog items
    this.inventoryService.getItems({ active: true, size: 500 }).subscribe({
      next: page => {
        this.catalogItems.set(page.content);
        this.loadingData.set(false);
      },
      error: () => {
        this.loadingData.set(false);
      }
    });
  }

  createLineGroup(): FormGroup {
    const accList = this.accounts();
    const rateList = this.taxRates();
    // Look for default expense account (code 5000 or type EXPENSE)
    const expAcc = accList.find(a => a.code?.startsWith('5') || a.accountType === 'EXPENSE');
    // Look for Saudi standard 15% tax rate
    const standardTax = rateList.find(t => t.code === 'VAT15' || t.rate === 15)
      || rateList.find(t => t.code.includes('STANDARD'))
      || rateList[0];

    return this.fb.group({
      itemId: [null],
      description: ['', [Validators.required]],
      accountId: [expAcc ? expAcc.id : (accList.length > 0 ? accList[0].id : null), [Validators.required]],
      quantity: [1, [Validators.required, Validators.min(0.0001)]],
      unitPrice: [0, [Validators.required, Validators.min(0)]],
      taxRateId: [standardTax ? standardTax.id : null]
    });
  }

  openQuickItem(initialName: string, lineIndex: number): void {
    this.quickItemInitialName.set(initialName);
    this.quickItemLineIndex.set(lineIndex);
    this.showQuickItemModal.set(true);
  }

  onQuickItemCreated(item: Item): void {
    this.catalogItems.update(list => [...list, item]);
    const idx = this.quickItemLineIndex();
    if (idx !== null && idx >= 0 && idx < this.linesArray.length) {
      this.linesArray.at(idx).patchValue({ itemId: item.id });
      this.onItemPicked(idx, item);
    }
    this.quickItemLineIndex.set(null);
  }

  onItemPicked(index: number, item: Item | null): void {
    const lineGroup = this.linesArray.at(index) as FormGroup;
    if (item) {
      lineGroup.patchValue({
        description: item.name,
        unitPrice: item.purchasePrice || 0,
        taxRateId: item.taxRateId ?? lineGroup.get('taxRateId')?.value,
        accountId: item.inventoryAccountId ?? item.cogsAccountId ?? lineGroup.get('accountId')?.value
      });
      this.fetchItemStock(item.id);
    }
  }

  onItemSelect(index: number, event: Event): void {
    const target = event.target as HTMLSelectElement;
    const itemId = Number(target.value);
    const item = this.catalogItems().find(i => i.id === itemId) || null;
    this.onItemPicked(index, item);
  }

  private fetchItemStock(itemId: number): void {
    const whId = this.billForm.get('warehouseId')?.value;
    if (whId) {
      this.inventoryService.getStockBalance(itemId, whId).subscribe({
        next: bal => {
          this.stockBalances.update(prev => {
            const next = new Map(prev);
            next.set(`${itemId}_${whId}`, bal?.qtyOnHand ?? 0);
            return next;
          });
        },
        error: () => {
          this.stockBalances.update(prev => {
            const next = new Map(prev);
            next.set(`${itemId}_${whId}`, 0);
            return next;
          });
        }
      });
    }
  }

  private refreshAllLineStock(): void {
    for (let i = 0; i < this.linesArray.length; i++) {
      const itemId = this.linesArray.at(i).get('itemId')?.value;
      if (itemId) {
        this.fetchItemStock(itemId);
      }
    }
  }

  getLineStockInfo(index: number): string | null {
    const line = this.linesArray.at(index);
    const itemId = line.get('itemId')?.value;
    if (!itemId) return null;

    const item = this.catalogItems().find(i => i.id === itemId);
    if (!item) return null;

    const whId = this.billForm.get('warehouseId')?.value;
    const wh = this.warehouses().find(w => w.id === whId);
    const key = `${itemId}_${whId}`;
    const onHand = this.stockBalances().get(key) ?? 0;

    return `Current Stock: ${onHand} ${item.unit} in ${wh ? wh.code : 'Warehouse'}`;
  }

  addLine(): void {
    this.linesArray.push(this.createLineGroup());
    this.recalculateAllTotals();
  }

  removeLine(index: number): void {
    if (this.linesArray.length > 1) {
      this.linesArray.removeAt(index);
      this.recalculateAllTotals();
    } else {
      this.notificationService.warning('A bill must contain at least one line item.');
    }
  }

  openQuickVendor(initialName: string): void {
    this.quickVendorInitialName.set(initialName);
    this.showQuickVendorModal.set(true);
  }

  onQuickVendorCreated(vendor: Vendor): void {
    this.vendors.update(list => [...list, vendor]);
    this.billForm.patchValue({ vendorId: vendor.id });
    this.onVendorPicked(vendor);
  }

  onVendorPicked(vendor: Vendor | null): void {
    this.selectedVendor.set(vendor);

    if (vendor) {
      const terms = vendor.paymentTermsDays ?? 30;
      const billDate = this.billForm.get('billDate')?.value || new Date().toISOString().substring(0, 10);
      const computedDueDate = this.calculateDueDateFromDate(billDate, terms);

      this.billForm.patchValue({
        paymentTermsDays: terms,
        dueDate: computedDueDate,
        currencyCode: vendor.currencyCode || this.baseCurrency()
      });
    }
  }

  onVendorSelect(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const vendorId = Number(target.value);
    const vendor = this.vendors().find(v => v.id === vendorId) || null;
    this.onVendorPicked(vendor);
  }

  onBillDateOrTermsChange(): void {
    const billDate = this.billForm.get('billDate')?.value;
    const terms = Number(this.billForm.get('paymentTermsDays')?.value) || 0;
    if (billDate) {
      const computedDueDate = this.calculateDueDateFromDate(billDate, terms);
      this.billForm.patchValue({ dueDate: computedDueDate }, { emitEvent: false });
    }
  }

  private calculateDueDateFromDate(dateStr: string, days: number): string {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    d.setDate(d.getDate() + days);
    return d.toISOString().substring(0, 10);
  }

  getLineCalculatedValues(index: number): LineCalculationResult {
    const group = this.linesArray.at(index);
    if (!group) {
      return { grossAmount: 0, discountAmount: 0, netAmount: 0, taxAmount: 0, lineTotal: 0 };
    }
    const qty = group.get('quantity')?.value || 0;
    const price = group.get('unitPrice')?.value || 0;
    const taxRateId = group.get('taxRateId')?.value;

    let taxPct = 0;
    if (taxRateId) {
      const rate = this.taxRates().find(r => r.id === Number(taxRateId));
      if (rate) taxPct = rate.rate;
    }

    return LineTotalsCalculator.calculateLine(qty, price, 0, taxPct);
  }

  private recalculateAllTotals(): void {
    const rates = this.taxRates();
    const linesData = this.linesArray.controls.map(control => {
      const taxRateId = control.get('taxRateId')?.value;
      let taxRatePct = 0;
      if (taxRateId) {
        const rate = rates.find(r => r.id === Number(taxRateId));
        if (rate) taxRatePct = rate.rate;
      }
      return {
        quantity: Number(control.get('quantity')?.value) || 0,
        unitPrice: Number(control.get('unitPrice')?.value) || 0,
        discountPct: 0,
        taxRatePct
      };
    });

    this.totals.set(LineTotalsCalculator.calculateInvoiceTotals(linesData));
  }

  private preparePayload(): BillRequest | null {
    if (this.billForm.invalid) {
      this.billForm.markAllAsTouched();
      this.notificationService.error('Please complete all required fields and correct invalid line entries.');
      return null;
    }

    const formVal = this.billForm.getRawValue();
    const lines: BillLineRequest[] = formVal.lines.map((l: any, idx: number) => ({
      lineNo: idx + 1,
      originalBillLineId: l.originalBillLineId ? Number(l.originalBillLineId) : undefined,
      itemId: l.itemId ? Number(l.itemId) : undefined,
      warehouseId: formVal.warehouseId ? Number(formVal.warehouseId) : undefined,
      description: l.description.trim(),
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      taxRateId: l.taxRateId ? Number(l.taxRateId) : undefined,
      accountId: Number(l.accountId)
    }));

    const orig = this.originalBill();
    return {
      docType: formVal.docType,
      vendorInvoiceNo: formVal.vendorInvoiceNo?.trim() || undefined,
      vendorId: Number(formVal.vendorId),
      billDate: formVal.billDate,
      dueDate: formVal.dueDate,
      currencyCode: formVal.currencyCode,
      exchangeRate: Number(formVal.exchangeRate) || 1.0,
      notes: formVal.notes?.trim() || undefined,
      originalBillId: orig ? orig.id : undefined,
      returnReason: formVal.docType === 'DEBIT_NOTE' ? (formVal.returnReason?.trim() || undefined) : undefined,
      returnInventory: formVal.docType === 'DEBIT_NOTE' ? Boolean(formVal.returnInventory) : undefined,
      lines
    };
  }

  private loadOriginalBillForReturn(billId: number): void {
    this.billService.getBillById(billId).subscribe({
      next: orig => {
        if (orig.docType !== 'BILL' || orig.status === 'DRAFT' || orig.status === 'VOID') {
          this.notificationService.error('Debit notes can only be issued against an approved purchase bill.');
          this.router.navigate(['/purchases/bills']);
          return;
        }
        this.originalBill.set(orig);
        this.billForm.patchValue({
          docType: 'DEBIT_NOTE',
          vendorId: orig.vendorId,
          vendorInvoiceNo: '',
          currencyCode: orig.currencyCode,
          exchangeRate: orig.exchangeRate || 1.0,
          notes: `Debit Note / Purchase Return for Bill #${orig.billNo}`,
          returnReason: '',
          returnInventory: true
        });
        this.billForm.get('vendorInvoiceNo')?.clearValidators();
        this.billForm.get('vendorInvoiceNo')?.updateValueAndValidity();
        this.billForm.get('returnReason')?.setValidators([Validators.required, Validators.minLength(3)]);
        this.billForm.get('returnReason')?.updateValueAndValidity();
        this.billForm.get('docType')?.disable();
        this.billForm.get('vendorId')?.disable();
        this.billForm.get('currencyCode')?.disable();

        const v = this.vendors().find(item => item.id === orig.vendorId);
        if (v) this.selectedVendor.set(v);

        this.billService.getReturnableLines(billId).subscribe({
          next: rLines => {
            const metaMap = new Map<number, ReturnableBillLine>();
            const available = rLines.filter(rl => Number(rl.remainingQty) > 0);
            if (available.length === 0) {
              this.notificationService.warning(`Bill #${orig.billNo} has already been fully returned.`);
              return;
            }
            this.linesArray.clear();
            for (const rl of available) {
              metaMap.set(rl.originalBillLineId, rl);
              const group = this.fb.group({
                originalBillLineId: [rl.originalBillLineId],
                itemId: [rl.itemId ?? null],
                description: [rl.description, [Validators.required]],
                accountId: [rl.accountId, [Validators.required]],
                quantity: [rl.remainingQty, [Validators.required, Validators.min(0.0001), Validators.max(rl.remainingQty)]],
                unitPrice: [rl.unitPrice, [Validators.required, Validators.min(0)]],
                taxRateId: [rl.taxRateId ?? null]
              });
              this.linesArray.push(group);
              if (rl.warehouseId && !this.billForm.get('warehouseId')?.value) {
                this.billForm.patchValue({ warehouseId: rl.warehouseId });
              }
            }
            this.returnableLineMeta.set(metaMap);
            this.recalculateAllTotals();
          },
          error: () => {
            this.notificationService.error('Failed to load returnable lines for original bill.');
          }
        });
      },
      error: () => {
        this.notificationService.error('Original bill not found.');
        this.router.navigate(['/purchases/bills']);
      }
    });
  }

  getReturnableMeta(index: number): ReturnableBillLine | null {
    const lineId = this.linesArray.at(index)?.get('originalBillLineId')?.value;
    if (!lineId) return null;
    return this.returnableLineMeta().get(Number(lineId)) ?? null;
  }

  saveDraft(): void {
    const payload = this.preparePayload();
    if (!payload) return;

    this.saving.set(true);
    clearServerFieldErrors(this.billForm);
    this.billService.createBill(payload).subscribe({
      next: created => {
        this.saving.set(false);
        this.notificationService.success(`Draft Bill ${created.billNo || '#' + created.id} saved successfully!`);
        this.router.navigate(['/purchases/bills']);
      },
      error: err => {
        this.saving.set(false);
        applyServerFieldErrors(this.billForm, err);
      }
    });
  }

  approveBill(): void {
    const payload = this.preparePayload();
    if (!payload) return;

    this.saving.set(true);
    clearServerFieldErrors(this.billForm);
    this.billService.createBill(payload).subscribe({
      next: created => {
        // Approve bill to post to General Ledger
        this.billService.approveBill(created.id).subscribe({
          next: approved => {
            this.saving.set(false);
            this.notificationService.success(`Bill ${approved.billNo} approved and successfully posted to General Ledger!`);
            this.router.navigate(['/purchases/bills']);
          },
          error: err => {
            this.saving.set(false);
            this.notificationService.warning(`Bill saved as Draft (#${created.id}), but approval failed: ` + (err?.error?.message || 'Unknown error'));
            this.router.navigate(['/purchases/bills']);
          }
        });
      },
      error: err => {
        this.saving.set(false);
        applyServerFieldErrors(this.billForm, err);
      }
    });
  }
}

