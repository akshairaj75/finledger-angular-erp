import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { BankAccount } from '../../../core/models/bank-account.model';
import { Customer } from '../../../core/models/customer.model';
import { OpenInvoice } from '../../../core/models/invoice.model';
import { PaymentMethod, ReceiptAllocationRequest, ReceiptRequest } from '../../../core/models/receipt.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { QuickCustomerModalComponent } from '../../../shared/components/quick-customer-modal/quick-customer-modal.component';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BankAccountService } from '../services/bank-account.service';
import { CustomerService } from '../services/customer.service';
import { InvoiceService } from '../services/invoice.service';
import { ReceiptService } from '../services/receipt.service';

interface EditableOpenInvoice extends OpenInvoice {
  allocatedAmount: number;
}

@Component({
  selector: 'app-receipt-form',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, TranslatePipe, SearchableSelectComponent, QuickCustomerModalComponent],
  templateUrl: './receipt-form.component.html',
  styleUrls: ['./receipt-form.component.css']
})
export class ReceiptFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private router = inject(Router);
  private customerService = inject(CustomerService);
  private invoiceService = inject(InvoiceService);
  private receiptService = inject(ReceiptService);
  private bankAccountService = inject(BankAccountService);
  private notificationService = inject(NotificationService);

  receiptForm!: FormGroup;

  customers = signal<Customer[]>([]);
  selectedCustomer = signal<Customer | null>(null);
  showQuickCustomerModal = signal(false);
  quickCustomerInitialName = signal('');
  bankAccounts = signal<BankAccount[]>([]);
  selectedBankAccount = signal<BankAccount | null>(null);

  openInvoices = signal<EditableOpenInvoice[]>([]);
  pendingCreditNoteCount = signal(0);
  pendingCreditNoteTotal = signal(0);
  loadingInvoices = signal(false);
  submitting = signal(false);
  private formAmount = signal(0);

  readonly paymentMethods: PaymentMethod[] = ['BANK_TRANSFER', 'CHEQUE', 'CASH', 'CARD'];

  ngOnInit(): void {
    this.initForm();
    this.loadDependencies();
  }

  private initForm(): void {
    const today = new Date().toISOString().substring(0, 10);

    this.receiptForm = this.fb.group({
      customerId: [null, [Validators.required]],
      receiptDate: [today, [Validators.required]],
      bankAccountId: [null, [Validators.required]],
      paymentMethod: ['BANK_TRANSFER' as PaymentMethod, [Validators.required]],
      reference: [''],
      currencyCode: [this.baseCurrency(), [Validators.required]],
      amount: [null, [Validators.required, Validators.min(0.01)]]
    });

    // Re-run auto allocation on amount change
    this.receiptForm.get('amount')?.valueChanges.subscribe(val => {
      const numeric = Number(val) || 0;
      this.formAmount.set(numeric);
      if (this.openInvoices().length > 0) {
        this.autoAllocateOldestFirst(numeric);
      }
    });

    this.receiptForm.get('bankAccountId')?.valueChanges.subscribe(accId => {
      this.selectedBankAccount.set(this.bankAccounts().find(b => b.id === Number(accId)) || null);
    });
  }

  private loadDependencies(): void {
    this.customerService.getCustomers({ page: 0, size: 200, isActive: true }).subscribe({
      next: page => {
        this.customers.set(page.content);
      }
    });

    this.bankAccountService.getBankAccounts().subscribe({
      next: accounts => {
        const active = accounts.filter(a => a.isActive);
        this.bankAccounts.set(active);
        if (active.length > 0) {
          this.receiptForm.patchValue({ bankAccountId: active[0].id });
          this.selectedBankAccount.set(active[0]);
        }
      }
    });
  }

  openQuickCustomer(initialName: string): void {
    this.quickCustomerInitialName.set(initialName);
    this.showQuickCustomerModal.set(true);
  }

  onQuickCustomerCreated(customer: Customer): void {
    this.customers.update(list => [...list, customer]);
    this.receiptForm.patchValue({ customerId: customer.id });
    this.onCustomerPicked(customer);
  }

  onCustomerPicked(customer: Customer | null): void {
    this.selectedCustomer.set(customer);
    this.openInvoices.set([]);
    this.pendingCreditNoteCount.set(0);
    this.pendingCreditNoteTotal.set(0);

    if (customer) {
      this.receiptForm.patchValue({ currencyCode: customer.currencyCode || this.baseCurrency() });
      this.loadOpenInvoices(customer.id);
      this.loadPendingCreditNotes(customer.id);
    }
  }

  private loadPendingCreditNotes(customerId: number): void {
    this.invoiceService.getInvoices({ customerId, docType: 'CREDIT_NOTE', size: 100 }).subscribe({
      next: page => {
        const pending = (page.content || []).filter(
          i => (i.status === 'SENT' || i.status === 'PARTIAL') && i.balanceDue > 0
        );
        this.pendingCreditNoteCount.set(pending.length);
        const total = pending.reduce((sum, i) => sum + (i.balanceDue || 0), 0);
        this.pendingCreditNoteTotal.set(Math.round(total * 100) / 100);
      },
      error: () => {
        this.pendingCreditNoteCount.set(0);
        this.pendingCreditNoteTotal.set(0);
      }
    });
  }

  onCustomerChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const custId = Number(target.value);
    const customer = this.customers().find(c => c.id === custId) || null;
    this.onCustomerPicked(customer);
  }

  private loadOpenInvoices(customerId: number): void {
    this.loadingInvoices.set(true);
    this.customerService.getOpenInvoices(customerId).subscribe({
      next: invoices => {
        // Sort oldest due date first (Section 4.7 FinLedger v2.0)
        const sorted = [...invoices].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        this.openInvoices.set(sorted.map(inv => ({
          ...inv,
          allocatedAmount: 0
        })));
        this.loadingInvoices.set(false);

        const currentAmt = Number(this.receiptForm.get('amount')?.value) || 0;
        if (currentAmt > 0) {
          this.autoAllocateOldestFirst(currentAmt);
        }
      },
      error: err => {
        this.loadingInvoices.set(false);
        this.notificationService.error(err?.error?.message || 'Failed to load open invoices');
      }
    });
  }

  autoAllocateOldestFirst(totalToAllocate?: number): void {
    const available = totalToAllocate !== undefined ? totalToAllocate : (Number(this.receiptForm.get('amount')?.value) || 0);
    let remaining = available;

    this.openInvoices.update(list =>
      list.map(inv => {
        if (remaining <= 0) {
          return { ...inv, allocatedAmount: 0 };
        }
        const canPay = Math.min(inv.balanceDue, remaining);
        const allocatedAmount = Math.round(canPay * 100) / 100;
        remaining = Math.round((remaining - allocatedAmount) * 100) / 100;
        return { ...inv, allocatedAmount };
      })
    );
  }

  clearAllocations(): void {
    this.openInvoices.update(list => list.map(inv => ({ ...inv, allocatedAmount: 0 })));
  }

  togglePayFull(inv: EditableOpenInvoice): void {
    const targetVal = inv.allocatedAmount === inv.balanceDue ? 0 : inv.balanceDue;
    this.openInvoices.update(list =>
      list.map(item => (item.id === inv.id ? { ...item, allocatedAmount: targetVal } : item))
    );
  }

  onManualAllocationChange(inv: EditableOpenInvoice, event: Event): void {
    const input = event.target as HTMLInputElement;
    let val = Number(input.value) || 0;
    if (val < 0) val = 0;
    if (val > inv.balanceDue) {
      val = inv.balanceDue;
      input.value = val.toString();
      this.notificationService.warning(`Cannot allocate more than invoice balance due (${inv.balanceDue} ${this.receiptForm.get('currencyCode')?.value || this.baseCurrency()})`);
    }
    const rounded = Math.round(val * 100) / 100;
    this.openInvoices.update(list =>
      list.map(item => (item.id === inv.id ? { ...item, allocatedAmount: rounded } : item))
    );
  }

  readonly totalAllocated = computed(() =>
    Math.round(this.openInvoices().reduce((sum, inv) => sum + (inv.allocatedAmount || 0), 0) * 100) / 100
  );

  readonly receivedAmount = computed(() => this.formAmount());

  readonly unappliedAmount = computed(() => {
    const diff = this.receivedAmount() - this.totalAllocated();
    return diff > 0 ? Math.round(diff * 100) / 100 : 0;
  });

  readonly isOverAllocated = computed(() => this.totalAllocated() > this.receivedAmount());

  submitReceipt(): void {
    if (this.receiptForm.invalid) {
      this.receiptForm.markAllAsTouched();
      this.notificationService.error('Please enter the customer, bank account, and received amount.');
      return;
    }

    if (this.isOverAllocated()) {
      this.notificationService.error(
        `Total allocated (${this.totalAllocated()} ${this.receiptForm.get('currencyCode')?.value || this.baseCurrency()}) cannot exceed the received amount (${this.receivedAmount()} ${this.receiptForm.get('currencyCode')?.value || this.baseCurrency()}).`
      );
      return;
    }

    const formVal = this.receiptForm.value;
    const allocations: ReceiptAllocationRequest[] = this.openInvoices()
      .filter(inv => inv.allocatedAmount > 0)
      .map(inv => ({
        invoiceId: inv.id,
        amount: inv.allocatedAmount
      }));

    const payload: ReceiptRequest = {
      customerId: Number(formVal.customerId),
      receiptDate: formVal.receiptDate,
      bankAccountId: Number(formVal.bankAccountId),
      paymentMethod: formVal.paymentMethod,
      reference: formVal.reference?.trim() || undefined,
      currencyCode: formVal.currencyCode,
      amount: Number(formVal.amount),
      allocations
    };

    this.submitting.set(true);
    this.receiptService.createReceipt(payload).subscribe({
      next: receipt => {
        this.submitting.set(false);
        this.notificationService.success(
          `Customer Receipt ${receipt.receiptNo} posted successfully! GL voucher created.`
        );
        this.router.navigate(['/sales/invoices']);
      },
      error: err => {
        this.submitting.set(false);
        this.notificationService.error(err?.error?.message || 'Failed to record and post receipt');
      }
    });
  }
}

