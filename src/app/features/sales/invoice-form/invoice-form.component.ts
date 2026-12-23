import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Account } from '../../../core/models/account.model';
import { Customer } from '../../../core/models/customer.model';
import { Item, Warehouse } from '../../../core/models/inventory.model';
import { Invoice, InvoiceDocType, InvoiceLineRequest, InvoiceRequest, ReturnableInvoiceLine, ZatcaInvoiceType } from '../../../core/models/invoice.model';
import { TaxRate } from '../../../core/models/tax-rate.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { QuickCustomerModalComponent } from '../../../shared/components/quick-customer-modal/quick-customer-modal.component';
import { QuickItemModalComponent } from '../../../shared/components/quick-item-modal/quick-item-modal.component';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { applyServerFieldErrors, clearServerFieldErrors } from '../../../core/utils/api-error.util';
import { AccountService } from '../../accounting/services/account.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import { CustomerService } from '../services/customer.service';
import { InvoiceService } from '../services/invoice.service';
import { TaxRateService } from '../services/tax-rate.service';
import { InvoiceCalculationSummary, LineCalculationResult, LineTotalsCalculator } from '../validators/line-totals.calculator';

@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, TranslatePipe, SearchableSelectComponent, QuickCustomerModalComponent, QuickItemModalComponent],
  templateUrl: './invoice-form.component.html',
  styleUrls: ['./invoice-form.component.css']
})
export class InvoiceFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private customerService = inject(CustomerService);
  private invoiceService = inject(InvoiceService);
  private taxRateService = inject(TaxRateService);
  private accountService = inject(AccountService);
  private inventoryService = inject(InventoryService);
  private notificationService = inject(NotificationService);

  invoiceForm!: FormGroup;

  customers = signal<Customer[]>([]);
  selectedCustomer = signal<Customer | null>(null);
  showQuickCustomerModal = signal(false);
  quickCustomerInitialName = signal('');
  showQuickItemModal = signal(false);
  quickItemInitialName = signal('');
  quickItemLineIndex = signal<number | null>(null);
  taxRates = signal<TaxRate[]>([]);
  accounts = signal<Account[]>([]);
  warehouses = signal<Warehouse[]>([]);
  catalogItems = signal<Item[]>([]);
  stockBalances = signal<Map<string, number>>(new Map());
  billableExpenses = signal<any[]>([]);
  loadingBillableExpenses = signal(false);

  loadingData = signal(true);
  saving = signal(false);
  previewingPdf = signal(false);

  // Partial Return / Credit Note linkage
  originalInvoice = signal<Invoice | null>(null);
  returnableLineMeta = signal<Map<number, ReturnableInvoiceLine>>(new Map());

  totals = signal<InvoiceCalculationSummary>({
    subtotal: 0,
    discountTotal: 0,
    taxTotal: 0,
    total: 0
  });

  ngOnInit(): void {
    this.initForm();
    this.loadDependencies();
    const creditNoteFor = this.route.snapshot.queryParamMap.get('creditNoteFor');
    if (creditNoteFor && !Number.isNaN(Number(creditNoteFor))) {
      this.loadOriginalInvoiceForReturn(Number(creditNoteFor));
    }
  }

  private initForm(): void {
    const today = new Date().toISOString().substring(0, 10);
    const defaultDueDate = this.calculateDueDateFromDate(today, 30);

    this.invoiceForm = this.fb.group({
      docType: ['INVOICE' as InvoiceDocType, [Validators.required]],
      zatcaInvoiceType: ['STANDARD' as ZatcaInvoiceType, [Validators.required]],
      customerId: [null, [Validators.required]],
      warehouseId: [null],
      invoiceDate: [today, [Validators.required]],
      paymentTermsDays: [30, [Validators.required, Validators.min(0)]],
      dueDate: [defaultDueDate, [Validators.required]],
      currencyCode: [this.baseCurrency(), [Validators.required]],
      exchangeRate: [1.0, [Validators.required, Validators.min(0.000001)]],
      notes: ['Thank you for your business. Payment is due within agreed terms.'],
      returnReason: [''],
      restockInventory: [true],
      lines: this.fb.array([])
    });

    this.invoiceForm.get('warehouseId')?.valueChanges.subscribe(() => {
      this.refreshAllLineStock();
    });

    // Add first line by default
    this.addLine();

    // Listen to form changes for live total recalculation
    this.invoiceForm.valueChanges.subscribe(() => {
      this.recalculateAllTotals();
    });
  }

  get linesArray(): FormArray {
    return this.invoiceForm.get('lines') as FormArray;
  }

  private loadDependencies(): void {
    this.loadingData.set(true);

    // Load customers
    this.customerService.getCustomers({ page: 0, size: 200, isActive: true }).subscribe({
      next: page => {
        this.customers.set(page.content);
      }
    });

    // Load tax rates
    this.taxRateService.getTaxRates().subscribe({
      next: rates => {
        this.taxRates.set(rates);
        this.recalculateAllTotals();
      }
    });

    // Load active non-group revenue (INCOME) accounts
    this.accountService.getAccounts(0, 500).subscribe({
      next: page => {
        const postable = (page.content || []).filter(a => !a.isGroup && a.isActive !== false);
        const income = postable.filter(a => a.accountType === 'INCOME');
        this.accounts.set(income.length > 0 ? income : postable);
      }
    });

    // Load warehouses
    this.inventoryService.getWarehouses().subscribe({
      next: whs => {
        this.warehouses.set(whs);
        const defaultWh = whs.find(w => w.isDefault) || (whs.length > 0 ? whs[0] : null);
        if (defaultWh) {
          this.invoiceForm.patchValue({ warehouseId: defaultWh.id });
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
    // Look for default revenue account (code 4000 or type INCOME)
    const revAcc = accList.find(a => a.code === '4000' || a.accountType === 'INCOME');
    // Look for Saudi standard 15% tax rate
    const standardTax = rateList.find(t => t.code === 'VAT15' || t.rate === 15)
      || rateList.find(t => t.code.includes('STANDARD'))
      || rateList[0];

    return this.fb.group({
      originalInvoiceLineId: [null],
      itemId: [null],
      description: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(1000)]],
      accountId: [revAcc ? revAcc.id : (accList.length > 0 ? accList[0].id : null), [Validators.required]],
      quantity: [1, [Validators.required, Validators.min(0.0001)]],
      unitPrice: [0, [Validators.required, Validators.min(0)]],
      discountPct: [0, [Validators.min(0), Validators.max(100)]],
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
        unitPrice: item.salesPrice || 0,
        taxRateId: item.taxRateId ?? lineGroup.get('taxRateId')?.value,
        accountId: item.incomeAccountId ?? lineGroup.get('accountId')?.value
      });
      this.fetchItemStock(item.id);
    }
  }

  onItemSelect(index: number, _event?: Event): void {
    const lineGroup = this.linesArray.at(index) as FormGroup;
    const itemId = Number(lineGroup.get('itemId')?.value);
    const item = this.catalogItems().find(i => i.id === itemId) || null;
    this.onItemPicked(index, item);
  }

  private fetchItemStock(itemId: number): void {
    const whId = this.invoiceForm.get('warehouseId')?.value;
    if (whId) {
      this.inventoryService.getStockBalance(itemId, whId).subscribe({
        next: bal => {
          this.stockBalances.update(prev => {
            const next = new Map(prev);
            next.set(`${itemId}_${whId}`, bal ? (bal.qtyAvailable ?? bal.qtyOnHand ?? 0) : 0);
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
    if (!item || item.itemType !== 'INVENTORY') return null;

    const whId = this.invoiceForm.get('warehouseId')?.value;
    const wh = this.warehouses().find(w => w.id === whId);
    const key = `${itemId}_${whId}`;
    const avail = this.stockBalances().get(key) ?? 0;

    return `Available: ${avail} ${item.unit} in ${wh ? wh.code : 'Warehouse'}`;
  }

  getLineStockWarning(index: number): string | null {
    if (this.originalInvoice()) return null;
    const line = this.linesArray.at(index);
    const itemId = line.get('itemId')?.value;
    if (!itemId) return null;

    const item = this.catalogItems().find(i => i.id === itemId);
    if (!item || item.itemType !== 'INVENTORY') return null;

    const whId = this.invoiceForm.get('warehouseId')?.value;
    const key = `${itemId}_${whId}`;
    const avail = this.stockBalances().get(key) ?? 0;
    const requested = Number(line.get('quantity')?.value || 0);

    if (requested > avail) {
      return `⚠️ Insufficient stock (Available: ${avail}, Requested: ${requested})`;
    }
    return null;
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
      this.notificationService.warning('An invoice must contain at least one line item.');
    }
  }

  openQuickCustomer(initialName: string): void {
    this.quickCustomerInitialName.set(initialName);
    this.showQuickCustomerModal.set(true);
  }

  onQuickCustomerCreated(customer: Customer): void {
    this.customers.update(list => [...list, customer]);
    this.invoiceForm.patchValue({ customerId: customer.id });
    this.onCustomerPicked(customer);
  }

  onCustomerPicked(customer: Customer | null): void {
    this.selectedCustomer.set(customer);

    if (customer) {
      const terms = customer.paymentTermsDays ?? 30;
      const invDate = this.invoiceForm.get('invoiceDate')?.value || new Date().toISOString().substring(0, 10);
      const computedDueDate = this.calculateDueDateFromDate(invDate, terms);

      this.invoiceForm.patchValue({
        zatcaInvoiceType: customer.trn?.trim() ? 'STANDARD' : 'SIMPLIFIED',
        paymentTermsDays: terms,
        dueDate: computedDueDate,
        currencyCode: customer.currencyCode || this.baseCurrency()
      });

      this.loadBillableExpenses(customer.id);
    } else {
      this.billableExpenses.set([]);
    }
  }

  onCustomerSelect(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const custId = Number(target.value);
    const customer = this.customers().find(c => c.id === custId) || null;
    this.onCustomerPicked(customer);
  }

  loadBillableExpenses(customerId: number): void {
    this.loadingBillableExpenses.set(true);
    this.invoiceService.getBillableExpenses(customerId).subscribe({
      next: (lines) => {
        this.billableExpenses.set(lines || []);
        this.loadingBillableExpenses.set(false);
      },
      error: () => {
        this.billableExpenses.set([]);
        this.loadingBillableExpenses.set(false);
      }
    });
  }

  addBillableExpenseLine(expLine: any): void {
    let revenueAccountId: number | null = null;
    if (this.accounts().length > 0) {
      const revAcc =
        this.accounts().find(a => a.code === '4100') ||
        this.accounts().find(a => (a as any).type === 'INCOME' || (a as any).accountType === 'INCOME') ||
        this.accounts()[0];
      revenueAccountId = revAcc.id;
    }

    const desc = expLine.categoryName
      ? `${expLine.categoryName}: ${expLine.description || 'Billable Expense'}`
      : (expLine.description || 'Billable Expense');

    const firstLine = this.linesArray.at(0);
    const isFirstLineEmpty = this.linesArray.length === 1 &&
      !firstLine.get('itemId')?.value &&
      !firstLine.get('description')?.value &&
      Number(firstLine.get('unitPrice')?.value || 0) === 0;

    if (isFirstLineEmpty) {
      firstLine.patchValue({
        description: desc,
        accountId: revenueAccountId,
        quantity: 1,
        unitPrice: expLine.amount || 0,
        taxRateId: expLine.taxRateId || null
      });
    } else {
      const newLine = this.createLineGroup();
      newLine.patchValue({
        description: desc,
        accountId: revenueAccountId,
        quantity: 1,
        unitPrice: expLine.amount || 0,
        taxRateId: expLine.taxRateId || null
      });
      this.linesArray.push(newLine);
    }

    this.billableExpenses.update(list => list.filter(item => item.id !== expLine.id));
    this.recalculateAllTotals();
    this.notificationService.success('Billable expense added to invoice lines');
  }

  addAllBillableExpenses(): void {
    const items = [...this.billableExpenses()];
    items.forEach(item => this.addBillableExpenseLine(item));
  }

  onInvoiceDateOrTermsChange(): void {
    const invDate = this.invoiceForm.get('invoiceDate')?.value;
    const terms = Number(this.invoiceForm.get('paymentTermsDays')?.value) || 0;
    if (invDate) {
      const computedDueDate = this.calculateDueDateFromDate(invDate, terms);
      this.invoiceForm.patchValue({ dueDate: computedDueDate }, { emitEvent: false });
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
    const disc = group.get('discountPct')?.value || 0;
    const taxRateId = group.get('taxRateId')?.value;

    let taxPct = 0;
    if (taxRateId) {
      const rate = this.taxRates().find(r => r.id === Number(taxRateId));
      if (rate) taxPct = rate.rate;
    }

    return LineTotalsCalculator.calculateLine(qty, price, disc, taxPct);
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
        discountPct: Number(control.get('discountPct')?.value) || 0,
        taxRatePct
      };
    });

    this.totals.set(LineTotalsCalculator.calculateInvoiceTotals(linesData));
  }

  isStandardMissingTrn(): boolean {
    const cust = this.selectedCustomer();
    const type = this.invoiceForm?.get('zatcaInvoiceType')?.value as ZatcaInvoiceType | undefined;
    return type === 'STANDARD' && !!cust && !cust.trn?.trim();
  }

  private preparePayload(): InvoiceRequest | null {
    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      this.notificationService.error('Please complete all required fields and correct invalid line entries.');
      return null;
    }

    if (this.isStandardMissingTrn()) {
      this.notificationService.error('Standard (B2B) tax invoice requires a customer TRN / Tax ID. Add a TRN on the customer or select Simplified (B2C).');
      return null;
    }

    const formVal = this.invoiceForm.getRawValue();
    const lines: InvoiceLineRequest[] = formVal.lines.map((l: any, idx: number) => ({
      lineNo: idx + 1,
      originalInvoiceLineId: l.originalInvoiceLineId ? Number(l.originalInvoiceLineId) : undefined,
      itemId: l.itemId ? Number(l.itemId) : undefined,
      warehouseId: formVal.warehouseId ? Number(formVal.warehouseId) : undefined,
      description: l.description.trim(),
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      discountPct: Number(l.discountPct) || 0,
      taxRateId: l.taxRateId ? Number(l.taxRateId) : undefined,
      accountId: Number(l.accountId)
    }));

    const orig = this.originalInvoice();
    return {
      docType: formVal.docType,
      zatcaInvoiceType: formVal.zatcaInvoiceType,
      customerId: Number(formVal.customerId),
      invoiceDate: formVal.invoiceDate,
      dueDate: formVal.dueDate,
      currencyCode: formVal.currencyCode,
      exchangeRate: Number(formVal.exchangeRate) || 1.0,
      notes: formVal.notes?.trim() || undefined,
      originalInvoiceId: orig ? orig.id : undefined,
      returnReason: formVal.docType === 'CREDIT_NOTE' ? (formVal.returnReason?.trim() || undefined) : undefined,
      restockInventory: formVal.docType === 'CREDIT_NOTE' ? Boolean(formVal.restockInventory) : undefined,
      lines
    };
  }

  private loadOriginalInvoiceForReturn(invoiceId: number): void {
    this.invoiceService.getInvoiceById(invoiceId).subscribe({
      next: orig => {
        if (orig.docType !== 'INVOICE' || orig.status === 'DRAFT' || orig.status === 'VOID') {
          this.notificationService.error('Credit notes can only be issued against a posted sales invoice.');
          this.router.navigate(['/sales/invoices']);
          return;
        }
        this.originalInvoice.set(orig);
        this.invoiceForm.patchValue({
          docType: 'CREDIT_NOTE',
          zatcaInvoiceType: orig.zatcaInvoiceType || 'SIMPLIFIED',
          customerId: orig.customerId,
          currencyCode: orig.currencyCode,
          exchangeRate: orig.exchangeRate || 1.0,
          notes: `Credit Note / Sales Return for Invoice #${orig.invoiceNo}`,
          returnReason: '',
          restockInventory: true
        });
        this.invoiceForm.get('returnReason')?.setValidators([Validators.required, Validators.minLength(3)]);
        this.invoiceForm.get('returnReason')?.updateValueAndValidity();
        this.invoiceForm.get('docType')?.disable();
        this.invoiceForm.get('zatcaInvoiceType')?.disable();
        this.invoiceForm.get('customerId')?.disable();
        this.invoiceForm.get('currencyCode')?.disable();

        // Populate customer preview if already loaded
        const cust = this.customers().find(c => c.id === orig.customerId);
        if (cust) this.selectedCustomer.set(cust);

        // Fetch returnable lines with remaining quantities
        this.invoiceService.getReturnableLines(invoiceId).subscribe({
          next: rLines => {
            const metaMap = new Map<number, ReturnableInvoiceLine>();
            const availableLines = rLines.filter(rl => Number(rl.remainingQty) > 0);
            if (availableLines.length === 0) {
              this.notificationService.warning(`Invoice #${orig.invoiceNo} has already been fully credited.`);
              return;
            }
            this.linesArray.clear();
            for (const rl of availableLines) {
              metaMap.set(rl.originalInvoiceLineId, rl);
              const group = this.fb.group({
                originalInvoiceLineId: [rl.originalInvoiceLineId],
                itemId: [rl.itemId ?? null],
                description: [rl.description, [Validators.required, Validators.minLength(3), Validators.maxLength(1000)]],
                accountId: [rl.accountId, [Validators.required]],
                quantity: [rl.remainingQty, [Validators.required, Validators.min(0.0001), Validators.max(rl.remainingQty)]],
                unitPrice: [rl.unitPrice, [Validators.required, Validators.min(0)]],
                discountPct: [rl.discountPct ?? 0, [Validators.min(0), Validators.max(100)]],
                taxRateId: [rl.taxRateId ?? null]
              });
              this.linesArray.push(group);
              if (rl.warehouseId && !this.invoiceForm.get('warehouseId')?.value) {
                this.invoiceForm.patchValue({ warehouseId: rl.warehouseId });
              }
            }
            this.returnableLineMeta.set(metaMap);
            this.recalculateAllTotals();
          },
          error: () => {
            this.notificationService.error('Failed to load returnable lines for original invoice.');
          }
        });
      },
      error: () => {
        this.notificationService.error('Original invoice not found.');
        this.router.navigate(['/sales/invoices']);
      }
    });
  }

  getReturnableMeta(index: number): ReturnableInvoiceLine | null {
    const lineId = this.linesArray.at(index)?.get('originalInvoiceLineId')?.value;
    if (!lineId) return null;
    return this.returnableLineMeta().get(Number(lineId)) ?? null;
  }

  saveDraft(): void {
    const payload = this.preparePayload();
    if (!payload) return;

    this.saving.set(true);
    clearServerFieldErrors(this.invoiceForm);
    this.invoiceService.createInvoice(payload).subscribe({
      next: created => {
        this.saving.set(false);
        this.notificationService.success(`Draft Invoice ${created.invoiceNo || '#' + created.id} saved successfully!`);
        this.router.navigate(['/sales/invoices']);
      },
      error: err => {
        this.saving.set(false);
        applyServerFieldErrors(this.invoiceForm, err);
      }
    });
  }

  saveAndSend(): void {
    const payload = this.preparePayload();
    if (!payload) return;

    this.saving.set(true);
    clearServerFieldErrors(this.invoiceForm);
    this.invoiceService.createInvoice({ ...payload, send: true }).subscribe({
      next: sent => {
        this.saving.set(false);
        this.notificationService.success(`Invoice ${sent.invoiceNo || '#' + sent.id} successfully generated, posted to GL, and marked SENT!`);
        this.router.navigate(['/sales/invoices']);
      },
      error: err => {
        this.saving.set(false);
        applyServerFieldErrors(this.invoiceForm, err);
      }
    });
  }

  previewPdf(): void {
    const payload = this.preparePayload();
    if (!payload) return;

    this.previewingPdf.set(true);
    clearServerFieldErrors(this.invoiceForm);
    // Save as draft first, then fetch PDF
    this.invoiceService.createInvoice(payload).subscribe({
      next: created => {
        this.invoiceService.getInvoicePdf(created.id).subscribe({
          next: blob => {
            this.previewingPdf.set(false);
            const fileURL = URL.createObjectURL(blob);
            window.open(fileURL, '_blank');
            this.notificationService.success(`Invoice PDF generated successfully!`);
          },
          error: () => {
            this.previewingPdf.set(false);
          }
        });
      },
      error: err => {
        this.previewingPdf.set(false);
        applyServerFieldErrors(this.invoiceForm, err);
      }
    });
  }
}
