import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { BankAccount } from '../../../core/models/bank-account.model';
import { Bill, BillDocType, BillQuery, BillStatus, DebitNoteApplication, DebitNoteRefund, RefundPaymentMethod } from '../../../core/models/bill.model';
import { Page } from '../../../core/models/page.model';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BankAccountService } from '../../sales/services/bank-account.service';
import { BillService } from '../services/bill.service';

interface SummaryCards {
  draftCount: number;
  unpaidTotal: number;
  overdueTotal: number;
  paidThisMonthTotal: number;
}

@Component({
  selector: 'app-bill-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HasPermissionDirective, TranslatePipe, SearchableSelectComponent],
  templateUrl: './bill-list.component.html',
  styleUrls: ['./bill-list.component.css']
})
export class BillListComponent implements OnInit {
  private billService = inject(BillService);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private bankAccountService = inject(BankAccountService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  billsPage = signal<Page<Bill>>({
    content: [],
    page: 0,
    size: 15,
    totalElements: 0,
    totalPages: 0
  });

  summary = signal<SummaryCards>({
    draftCount: 0,
    unpaidTotal: 0,
    overdueTotal: 0,
    paidThisMonthTotal: 0
  });

  loading = signal(false);
  currentPage = signal(0);
  pageSize = 15;

  // Filter state
  searchQuery = signal('');
  filterDocType = signal<BillDocType | ''>('');
  filterStatus = signal<BillStatus | ''>('');
  filterFrom = signal('');
  filterTo = signal('');

  readonly statuses: BillStatus[] = ['DRAFT', 'APPROVED', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID'];

  // Detail Modal
  selectedBill = signal<Bill | null>(null);
  showDetailModal = signal(false);

  // Void Modal
  showVoidModal = signal(false);
  billToVoid = signal<Bill | null>(null);
  voidReason = signal('');
  voiding = signal(false);

  // Approving
  approvingId = signal<number | null>(null);

  // Row action dropdown menu
  openMenuId = signal<number | null>(null);
  menuPos = signal<{ top: number; right: number }>({ top: 0, right: 0 });

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openMenuId() !== null) {
      this.openMenuId.set(null);
    }
  }

  toggleActionMenu(bill: Bill, event: Event): void {
    event.stopPropagation();
    if (this.openMenuId() === bill.id) {
      this.openMenuId.set(null);
      return;
    }
    const btn = event.currentTarget as HTMLElement | null;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const estimatedMenuHeight = 190;
      const openUpward = rect.bottom + estimatedMenuHeight > window.innerHeight && rect.top > estimatedMenuHeight;
      this.menuPos.set({
        top: openUpward ? rect.top - estimatedMenuHeight : rect.bottom + 4,
        right: Math.max(12, window.innerWidth - rect.right)
      });
    }
    this.openMenuId.set(bill.id);
  }

  closeActionMenu(): void {
    this.openMenuId.set(null);
  }

  isOpenDebitNote(bill: Bill): boolean {
    return bill.docType === 'DEBIT_NOTE'
      && (bill.status === 'APPROVED' || bill.status === 'PARTIAL')
      && bill.balanceDue > 0;
  }

  // Vendor Refund Modal (for DEBIT_NOTE)
  bankAccounts = signal<BankAccount[]>([]);
  showRefundModal = signal(false);
  refundTarget = signal<Bill | null>(null);
  refundBankAccountId = signal<number | null>(null);
  refundDate = signal(new Date().toISOString().substring(0, 10));
  refundAmount = signal<number>(0);
  refundPaymentMethod = signal<RefundPaymentMethod>('BANK_TRANSFER');
  refundReference = signal('');
  refundNotes = signal('');
  refunding = signal(false);
  debitNoteRefunds = signal<DebitNoteRefund[]>([]);
  readonly refundPaymentMethods: RefundPaymentMethod[] = ['BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE'];

  // Apply Debit Note to Bill Modal
  showApplyModal = signal(false);
  applyTargetDn = signal<Bill | null>(null);
  openVendorBills = signal<Bill[]>([]);
  applyBillId = signal<number | null>(null);
  applyDate = signal(new Date().toISOString().substring(0, 10));
  applyAmount = signal<number>(0);
  applyNotes = signal('');
  applying = signal(false);
  debitNoteApplications = signal<DebitNoteApplication[]>([]);

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.searchQuery.set(params['q'] || '');
      this.filterDocType.set((params['docType'] as BillDocType) || '');
      this.filterStatus.set((params['status'] as BillStatus) || '');
      this.filterFrom.set(params['from'] || '');
      this.filterTo.set(params['to'] || '');
      this.currentPage.set(params['page'] ? Number(params['page']) : 0);
      this.loadBills();
    });
  }

  loadBills(): void {
    this.loading.set(true);
    const query: BillQuery = {
      page: this.currentPage(),
      size: this.pageSize,
      docType: this.filterDocType() || undefined,
      status: this.filterStatus() || undefined,
      from: this.filterFrom() || undefined,
      to: this.filterTo() || undefined,
      q: this.searchQuery().trim() || undefined
    };

    this.billService.getBills(query).subscribe({
      next: page => {
        this.billsPage.set(page);
        this.loading.set(false);
        this.calculateSummary(page.content);
      },
      error: () => {
        this.loading.set(false);
      }
    });
  }

  private calculateSummary(bills: Bill[]): void {
    const today = new Date().toISOString().substring(0, 10);
    const currentYearMonth = today.substring(0, 7);

    let draftCount = 0;
    let unpaidTotal = 0;
    let overdueTotal = 0;
    let paidThisMonthTotal = 0;

    for (const b of bills) {
      const isDn = b.docType === 'DEBIT_NOTE';
      if (b.status === 'DRAFT') {
        draftCount++;
      }
      if (b.status !== 'VOID' && b.status !== 'PAID') {
        const bal = b.balanceDue || 0;
        unpaidTotal += isDn ? -bal : bal;
      }
      if (!isDn) {
        const isPastDue = b.dueDate && b.dueDate < today && (b.balanceDue || 0) > 0;
        if (b.status === 'OVERDUE' || isPastDue) {
          overdueTotal += b.balanceDue || 0;
        }
        if (b.billDate && b.billDate.startsWith(currentYearMonth)) {
          paidThisMonthTotal += b.amountPaid || 0;
        }
      }
    }
    unpaidTotal = Math.max(0, unpaidTotal);

    this.summary.set({
      draftCount,
      unpaidTotal,
      overdueTotal,
      paidThisMonthTotal
    });
  }

  applyFilters(): void {
    this.currentPage.set(0);
    this.syncQueryParams();
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.filterDocType.set('');
    this.filterStatus.set('');
    this.filterFrom.set('');
    this.filterTo.set('');
    this.currentPage.set(0);
    this.syncQueryParams();
  }

  private syncQueryParams(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.searchQuery().trim() || null,
        docType: this.filterDocType() || null,
        status: this.filterStatus() || null,
        from: this.filterFrom() || null,
        to: this.filterTo() || null,
        page: this.currentPage() > 0 ? this.currentPage() : null
      },
      queryParamsHandling: 'merge'
    });
  }

  goToPage(p: number): void {
    if (p >= 0 && p < this.billsPage().totalPages) {
      this.currentPage.set(p);
      this.syncQueryParams();
    }
  }

  approveBill(bill: Bill, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.approvingId.set(bill.id);
    this.billService.approveBill(bill.id).subscribe({
      next: updated => {
        this.approvingId.set(null);
        this.notificationService.success(`Bill ${updated.billNo} approved and posted to General Ledger!`);
        this.loadBills();
        const sel = this.selectedBill();
        if (sel && sel.id === bill.id) {
          this.selectedBill.set(updated);
        }
      },
      error: () => {
        this.approvingId.set(null);
      }
    });
  }

  openVoidModal(bill: Bill, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.billToVoid.set(bill);
    this.voidReason.set('');
    this.showVoidModal.set(true);
  }

  closeVoidModal(): void {
    this.showVoidModal.set(false);
    this.billToVoid.set(null);
    this.voidReason.set('');
  }

  confirmVoid(): void {
    const target = this.billToVoid();
    if (!target) return;
    this.voiding.set(true);
    this.billService.voidBill(target.id, this.voidReason()).subscribe({
      next: () => {
        this.voiding.set(false);
        this.notificationService.success(`Bill ${target.billNo} voided and reversing entry created.`);
        this.closeVoidModal();
        this.loadBills();
        const sel = this.selectedBill();
        if (sel && sel.id === target.id) {
          this.closeDetailModal();
        }
      },
      error: () => {
        this.voiding.set(false);
      }
    });
  }

  viewDetails(bill: Bill): void {
    this.selectedBill.set(bill);
    this.debitNoteRefunds.set([]);
    this.debitNoteApplications.set([]);
    this.showDetailModal.set(true);
    if (bill.docType === 'DEBIT_NOTE' && bill.status !== 'DRAFT') {
      this.billService.getDebitNoteRefunds(bill.id).subscribe({
        next: list => this.debitNoteRefunds.set(list),
        error: () => this.debitNoteRefunds.set([])
      });
    }
    if (bill.status !== 'DRAFT') {
      this.billService.getDebitNoteApplications(bill.id).subscribe({
        next: list => this.debitNoteApplications.set(list),
        error: () => this.debitNoteApplications.set([])
      });
    }
  }

  closeDetailModal(): void {
    this.showDetailModal.set(false);
    this.selectedBill.set(null);
    this.debitNoteRefunds.set([]);
    this.debitNoteApplications.set([]);
  }

  openApplyModal(dn: Bill, event?: Event): void {
    if (event) event.stopPropagation();
    this.applyTargetDn.set(dn);
    this.applyBillId.set(null);
    this.applyDate.set(new Date().toISOString().substring(0, 10));
    this.applyAmount.set(Number(dn.balanceDue || 0));
    this.applyNotes.set('');
    this.openVendorBills.set([]);
    this.showApplyModal.set(true);

    this.billService.getBills({ vendorId: dn.vendorId, size: 100 }).subscribe({
      next: page => {
        const openBills = page.content.filter(
          b => b.docType === 'BILL' && b.status !== 'DRAFT' && b.status !== 'VOID' && b.status !== 'PAID' && (b.balanceDue || 0) > 0
        );
        this.openVendorBills.set(openBills);
        const preferred = dn.originalBillId
          ? openBills.find(b => b.id === dn.originalBillId)
          : openBills[0];
        if (preferred) {
          this.applyBillId.set(preferred.id);
          this.applyAmount.set(Math.min(Number(dn.balanceDue || 0), Number(preferred.balanceDue || 0)));
        }
      }
    });
  }

  onApplyBillPicked(bill: Bill | null): void {
    const dn = this.applyTargetDn();
    if (dn && bill) {
      this.applyAmount.set(Math.min(Number(dn.balanceDue || 0), Number(bill.balanceDue || 0)));
    }
  }

  getApplyMaxAmount(): number {
    const dn = this.applyTargetDn();
    const billId = this.applyBillId();
    const bill = this.openVendorBills().find(b => b.id === billId);
    if (!dn || !bill) return Number(dn?.balanceDue || 0);
    return Math.min(Number(dn.balanceDue || 0), Number(bill.balanceDue || 0));
  }

  closeApplyModal(): void {
    this.showApplyModal.set(false);
    this.applyTargetDn.set(null);
  }

  confirmApply(): void {
    const dn = this.applyTargetDn();
    const billId = this.applyBillId();
    const amount = Number(this.applyAmount());
    if (!dn || !billId || amount <= 0) return;

    this.applying.set(true);
    this.billService.applyDebitNote(dn.id, {
      billId,
      appliedDate: this.applyDate(),
      amount,
      notes: this.applyNotes().trim() || undefined
    }).subscribe({
      next: updated => {
        this.applying.set(false);
        this.notificationService.success(
          `Applied ${amount.toFixed(2)} ${updated.currencyCode} from ${updated.billNo} to bill.`
        );
        this.closeApplyModal();
        this.loadBills();
        const sel = this.selectedBill();
        if (sel && sel.id === updated.id) {
          this.selectedBill.set(updated);
          this.billService.getDebitNoteApplications(updated.id).subscribe({
            next: list => this.debitNoteApplications.set(list)
          });
        }
      },
      error: () => {
        this.applying.set(false);
      }
    });
  }

  unapplyDebitNote(app: DebitNoteApplication): void {
    const sel = this.selectedBill();
    if (!sel) return;
    this.billService.unapplyDebitNote(sel.id, app.id).subscribe({
      next: updated => {
        this.notificationService.success(`Unapplied ${app.amount.toFixed(2)} (${app.debitNoteNo} ↔ ${app.billNo}).`);
        this.selectedBill.set(updated);
        this.loadBills();
        this.billService.getDebitNoteApplications(updated.id).subscribe({
          next: list => this.debitNoteApplications.set(list)
        });
      }
    });
  }

  createDebitNote(bill: Bill, event?: Event): void {
    if (event) event.stopPropagation();
    this.closeDetailModal();
    this.router.navigate(['/purchases/bills/new'], {
      queryParams: { debitNoteFor: bill.id }
    });
  }

  openRefundModal(dn: Bill, event?: Event): void {
    if (event) event.stopPropagation();
    this.refundTarget.set(dn);
    this.refundDate.set(new Date().toISOString().substring(0, 10));
    this.refundAmount.set(Number(dn.balanceDue || 0));
    this.refundPaymentMethod.set('BANK_TRANSFER');
    this.refundReference.set('');
    this.refundNotes.set('');
    this.refundBankAccountId.set(null);
    this.showRefundModal.set(true);
    if (this.bankAccounts().length === 0) {
      this.bankAccountService.getBankAccounts().subscribe({
        next: list => {
          this.bankAccounts.set(list);
          if (list.length > 0 && !this.refundBankAccountId()) {
            this.refundBankAccountId.set(list[0].id);
          }
        }
      });
    } else if (!this.refundBankAccountId()) {
      this.refundBankAccountId.set(this.bankAccounts()[0].id);
    }
  }

  closeRefundModal(): void {
    this.showRefundModal.set(false);
    this.refundTarget.set(null);
  }

  confirmRefund(): void {
    const target = this.refundTarget();
    const bankAccountId = this.refundBankAccountId();
    const amount = Number(this.refundAmount());
    if (!target || !bankAccountId || amount <= 0) return;

    this.refunding.set(true);
    this.billService.refundDebitNote(target.id, {
      bankAccountId,
      refundDate: this.refundDate(),
      amount,
      paymentMethod: this.refundPaymentMethod(),
      reference: this.refundReference().trim() || undefined,
      notes: this.refundNotes().trim() || undefined
    }).subscribe({
      next: updated => {
        this.refunding.set(false);
        this.notificationService.success(
          `Vendor refund of ${amount.toFixed(2)} ${updated.currencyCode} recorded for ${updated.billNo}.`
        );
        this.closeRefundModal();
        this.loadBills();
        const sel = this.selectedBill();
        if (sel && sel.id === updated.id) {
          this.selectedBill.set(updated);
          this.billService.getDebitNoteRefunds(updated.id).subscribe({
            next: list => this.debitNoteRefunds.set(list)
          });
        }
      },
      error: () => {
        this.refunding.set(false);
      }
    });
  }

  getStatusClass(status: BillStatus): string {
    switch (status) {
      case 'DRAFT': return 'chip-draft';
      case 'APPROVED': return 'chip-sent';
      case 'PARTIAL': return 'chip-partial';
      case 'PAID': return 'chip-paid';
      case 'OVERDUE': return 'chip-overdue';
      case 'VOID': return 'chip-void';
      default: return 'chip-draft';
    }
  }

  isOverdue(bill: Bill): boolean {
    if (bill.status === 'PAID' || bill.status === 'VOID') return false;
    const today = new Date().toISOString().substring(0, 10);
    return bill.dueDate < today && bill.balanceDue > 0;
  }
}

