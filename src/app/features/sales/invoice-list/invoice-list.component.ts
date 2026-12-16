import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { BankAccount } from '../../../core/models/bank-account.model';
import { CreditNoteRefund, Invoice, InvoiceQuery, InvoiceStatus, RefundPaymentMethod, ZatcaStatus } from '../../../core/models/invoice.model';
import { Page } from '../../../core/models/page.model';
import { NotificationService } from '../../../core/services/notification.service';
import { BankAccountService } from '../services/bank-account.service';
import { InvoiceService } from '../services/invoice.service';

interface SummaryCards {
  draftCount: number;
  unpaidTotal: number;
  overdueTotal: number;
  paidThisMonthTotal: number;
}

@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HasPermissionDirective, TranslatePipe, SearchableSelectComponent],
  templateUrl: './invoice-list.component.html',
  styleUrls: ['./invoice-list.component.css']
})
export class InvoiceListComponent implements OnInit {
  private invoiceService = inject(InvoiceService);
  private bankAccountService = inject(BankAccountService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  invoicesPage = signal<Page<Invoice>>({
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
  filterStatus = signal<InvoiceStatus | ''>('');
  filterFrom = signal('');
  filterTo = signal('');

  readonly statuses: InvoiceStatus[] = ['DRAFT', 'SENT', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID'];

  // Detail Modal
  selectedInvoice = signal<Invoice | null>(null);
  showDetailModal = signal(false);

  // Void Modal
  showVoidModal = signal(false);
  invoiceToVoid = signal<Invoice | null>(null);
  voidReason = signal('');
  voiding = signal(false);

  // Action in progress
  sendingId = signal<number | null>(null);
  pdfLoadingId = signal<number | null>(null);
  zatcaSubmittingId = signal<number | null>(null);
  zatcaXmlLoadingId = signal<number | null>(null);
  zatcaErrorInvoice = signal<Invoice | null>(null);

  // Refund Credit Note Modal
  bankAccounts = signal<BankAccount[]>([]);
  showRefundModal = signal(false);
  refundTarget = signal<Invoice | null>(null);
  refundBankAccountId = signal<number | null>(null);
  refundDate = signal(new Date().toISOString().substring(0, 10));
  refundAmount = signal<number>(0);
  refundPaymentMethod = signal<RefundPaymentMethod>('BANK_TRANSFER');
  refundReference = signal('');
  refundNotes = signal('');
  refunding = signal(false);
  creditNoteRefunds = signal<CreditNoteRefund[]>([]);
  readonly refundPaymentMethods: RefundPaymentMethod[] = ['BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE'];

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.searchQuery.set(params['q'] || '');
      this.filterStatus.set((params['status'] as InvoiceStatus) || '');
      this.filterFrom.set(params['from'] || '');
      this.filterTo.set(params['to'] || '');
      this.currentPage.set(params['page'] ? Number(params['page']) : 0);
      this.loadInvoices();
    });
  }

  loadInvoices(): void {
    this.loading.set(true);
    const query: InvoiceQuery = {
      page: this.currentPage(),
      size: this.pageSize,
      from: this.filterFrom() || undefined,
      to: this.filterTo() || undefined,
      status: this.filterStatus() || undefined,
      q: this.searchQuery().trim() || undefined
    };

    this.invoiceService.getInvoices(query).subscribe({
      next: page => {
        this.invoicesPage.set(page);
        this.loading.set(false);
        this.calculateSummary(page.content);
      },
      error: () => {
        this.loading.set(false);
      }
    });
  }

  private calculateSummary(invoices: Invoice[]): void {
    const today = new Date().toISOString().substring(0, 10);
    const currentYearMonth = today.substring(0, 7); // YYYY-MM

    let draftCount = 0;
    let unpaidTotal = 0;
    let overdueTotal = 0;
    let paidThisMonthTotal = 0;

    for (const inv of invoices) {
      if (inv.status === 'DRAFT') {
        draftCount++;
      }
      if (inv.status !== 'VOID' && inv.status !== 'PAID') {
        unpaidTotal += inv.balanceDue || 0;
      }
      const isPastDue = inv.dueDate && inv.dueDate < today && (inv.balanceDue || 0) > 0;
      if (inv.status === 'OVERDUE' || isPastDue) {
        overdueTotal += inv.balanceDue || 0;
      }
      if (inv.invoiceDate && inv.invoiceDate.startsWith(currentYearMonth)) {
        paidThisMonthTotal += inv.amountPaid || 0;
      }
    }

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
        status: this.filterStatus() || null,
        from: this.filterFrom() || null,
        to: this.filterTo() || null,
        page: this.currentPage() > 0 ? this.currentPage() : null
      },
      queryParamsHandling: 'merge'
    });
  }

  goToPage(p: number): void {
    if (p >= 0 && p < this.invoicesPage().totalPages) {
      this.currentPage.set(p);
      this.syncQueryParams();
    }
  }

  sendInvoice(invoice: Invoice, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.sendingId.set(invoice.id);
    this.invoiceService.sendInvoice(invoice.id).subscribe({
      next: updated => {
        this.sendingId.set(null);
        this.notificationService.success(`Invoice ${updated.invoiceNo} posted to GL and marked SENT!`);
        this.loadInvoices();
        const sel = this.selectedInvoice();
        if (sel && sel.id === invoice.id) {
          this.selectedInvoice.set(updated);
        }
      },
      error: () => {
        this.sendingId.set(null);
      }
    });
  }

  downloadPdf(invoice: Invoice, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.pdfLoadingId.set(invoice.id);
    this.invoiceService.getInvoicePdf(invoice.id).subscribe({
      next: blob => {
        this.pdfLoadingId.set(null);
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${invoice.invoiceNo || 'invoice'}.pdf`;
        a.click();
        URL.revokeObjectURL(blobUrl);
      },
      error: () => {
        this.pdfLoadingId.set(null);
      }
    });
  }

  openVoidModal(invoice: Invoice, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.invoiceToVoid.set(invoice);
    this.voidReason.set('');
    this.showVoidModal.set(true);
  }

  closeVoidModal(): void {
    this.showVoidModal.set(false);
    this.invoiceToVoid.set(null);
    this.voidReason.set('');
  }

  confirmVoid(): void {
    const target = this.invoiceToVoid();
    if (!target) return;
    this.voiding.set(true);
    this.invoiceService.voidInvoice(target.id, this.voidReason()).subscribe({
      next: () => {
        this.voiding.set(false);
        this.notificationService.success(`Invoice ${target.invoiceNo} voided and reversing entry created.`);
        this.closeVoidModal();
        this.loadInvoices();
        const sel = this.selectedInvoice();
        if (sel && sel.id === target.id) {
          this.closeDetailModal();
        }
      },
      error: () => {
        this.voiding.set(false);
      }
    });
  }

  viewDetails(invoice: Invoice): void {
    this.selectedInvoice.set(invoice);
    this.creditNoteRefunds.set([]);
    this.showDetailModal.set(true);
    if (invoice.docType === 'CREDIT_NOTE' && invoice.status !== 'DRAFT') {
      this.invoiceService.getCreditNoteRefunds(invoice.id).subscribe({
        next: list => this.creditNoteRefunds.set(list),
        error: () => this.creditNoteRefunds.set([])
      });
    }
  }

  closeDetailModal(): void {
    this.showDetailModal.set(false);
    this.selectedInvoice.set(null);
    this.creditNoteRefunds.set([]);
  }

  openRefundModal(cn: Invoice, event?: Event): void {
    if (event) event.stopPropagation();
    this.refundTarget.set(cn);
    this.refundDate.set(new Date().toISOString().substring(0, 10));
    this.refundAmount.set(Number(cn.balanceDue || 0));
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
    this.invoiceService.refundCreditNote(target.id, {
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
          `Refund of ${amount.toFixed(2)} ${updated.currencyCode} recorded for ${updated.invoiceNo}.`
        );
        this.closeRefundModal();
        this.loadInvoices();
        const sel = this.selectedInvoice();
        if (sel && sel.id === updated.id) {
          this.selectedInvoice.set(updated);
          this.invoiceService.getCreditNoteRefunds(updated.id).subscribe({
            next: list => this.creditNoteRefunds.set(list)
          });
        }
      },
      error: () => {
        this.refunding.set(false);
      }
    });
  }

  getStatusClass(status: InvoiceStatus): string {
    switch (status) {
      case 'DRAFT': return 'chip-draft';
      case 'SENT': return 'chip-sent';
      case 'PARTIAL': return 'chip-partial';
      case 'PAID': return 'chip-paid';
      case 'OVERDUE': return 'chip-overdue';
      case 'VOID': return 'chip-void';
      default: return 'chip-draft';
    }
  }

  isOverdue(invoice: Invoice): boolean {
    if (invoice.status === 'PAID' || invoice.status === 'VOID') return false;
    const today = new Date().toISOString().substring(0, 10);
    return invoice.dueDate < today && invoice.balanceDue > 0;
  }

  submitToZatca(invoice: Invoice, event?: Event): void {
    if (event) event.stopPropagation();
    this.zatcaSubmittingId.set(invoice.id);
    this.invoiceService.submitToZatca(invoice.id).subscribe({
      next: updated => {
        this.zatcaSubmittingId.set(null);
        if (updated.zatcaStatus === 'REJECTED') {
          this.notificationService.error(updated.zatcaError || 'ZATCA rejected this invoice.');
        } else {
          this.notificationService.success(`Invoice ${updated.invoiceNo} ZATCA status: ${updated.zatcaStatus}`);
        }
        this.loadInvoices();
        const sel = this.selectedInvoice();
        if (sel && sel.id === invoice.id) {
          this.selectedInvoice.set(updated);
        }
      },
      error: err => {
        this.zatcaSubmittingId.set(null);
        this.notificationService.error(err?.error?.message || 'Failed to submit invoice to ZATCA');
      }
    });
  }

  downloadZatcaXml(invoice: Invoice, event?: Event): void {
    if (event) event.stopPropagation();
    this.zatcaXmlLoadingId.set(invoice.id);
    this.invoiceService.downloadZatcaXml(invoice.id).subscribe({
      next: blob => {
        this.zatcaXmlLoadingId.set(null);
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${invoice.invoiceNo || 'invoice'}-zatca.xml`;
        a.click();
        URL.revokeObjectURL(blobUrl);
      },
      error: err => {
        this.zatcaXmlLoadingId.set(null);
        this.notificationService.error(err?.error?.message || 'Failed to download ZATCA XML');
      }
    });
  }

  openZatcaErrorModal(invoice: Invoice, event?: Event): void {
    if (event) event.stopPropagation();
    this.zatcaErrorInvoice.set(invoice);
  }

  closeZatcaErrorModal(): void {
    this.zatcaErrorInvoice.set(null);
  }

  createCreditNote(inv: Invoice, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.closeDetailModal();
    this.router.navigate(['/sales/invoices/new'], {
      queryParams: { creditNoteFor: inv.id }
    });
  }

  getZatcaStatusClass(status?: ZatcaStatus): string {
    switch (status) {
      case 'CLEARED': return 'zatca-cleared';
      case 'REPORTED': return 'zatca-reported';
      case 'WARNING': return 'zatca-warning';
      case 'REJECTED': return 'zatca-rejected';
      default: return 'zatca-not-submitted';
    }
  }
}

