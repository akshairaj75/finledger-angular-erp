import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { BankAccount } from '../../../core/models/bank-account.model';
import { ApplyCreditNoteRequest, CreditNoteApplication, CreditNoteRefund, Invoice, InvoiceDocType, InvoiceQuery, InvoiceStatus, RefundPaymentMethod, ZatcaStatus } from '../../../core/models/invoice.model';
import { Page } from '../../../core/models/page.model';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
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
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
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
  filterDocType = signal<InvoiceDocType | ''>('');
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

  // Row action dropdown menu
  openMenuId = signal<number | null>(null);
  menuPos = signal<{ top: number; right: number }>({ top: 0, right: 0 });

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openMenuId() !== null) {
      this.openMenuId.set(null);
    }
  }

  toggleActionMenu(inv: Invoice, event: Event): void {
    event.stopPropagation();
    if (this.openMenuId() === inv.id) {
      this.openMenuId.set(null);
      return;
    }
    const btn = event.currentTarget as HTMLElement | null;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const estimatedMenuHeight = 240;
      const openUpward = rect.bottom + estimatedMenuHeight > window.innerHeight && rect.top > estimatedMenuHeight;
      this.menuPos.set({
        top: openUpward ? rect.top - estimatedMenuHeight : rect.bottom + 4,
        right: Math.max(12, window.innerWidth - rect.right)
      });
    }
    this.openMenuId.set(inv.id);
  }

  closeActionMenu(): void {
    this.openMenuId.set(null);
  }

  needsZatcaSubmit(inv: Invoice): boolean {
    return inv.status !== 'DRAFT'
      && inv.status !== 'VOID'
      && inv.zatcaStatus !== 'CLEARED'
      && inv.zatcaStatus !== 'REPORTED'
      && inv.zatcaStatus !== 'WARNING'
      && inv.zatcaStatus !== 'PENDING_RECONCILIATION';
  }

  canVoidInvoice(inv: Invoice): boolean {
    return inv.status !== 'VOID'
      && inv.zatcaStatus !== 'CLEARED'
      && inv.zatcaStatus !== 'REPORTED'
      && inv.zatcaStatus !== 'WARNING'
      && inv.zatcaStatus !== 'PENDING_RECONCILIATION';
  }

  isOpenCreditNote(inv: Invoice): boolean {
    return inv.docType === 'CREDIT_NOTE'
      && (inv.status === 'SENT' || inv.status === 'PARTIAL')
      && inv.balanceDue > 0;
  }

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

  // Apply Credit Note to Invoice Modal
  showApplyModal = signal(false);
  applyTargetCn = signal<Invoice | null>(null);
  openCustomerInvoices = signal<Invoice[]>([]);
  applyInvoiceId = signal<number | null>(null);
  applyDate = signal(new Date().toISOString().substring(0, 10));
  applyAmount = signal<number>(0);
  applyNotes = signal('');
  applying = signal(false);
  creditNoteApplications = signal<CreditNoteApplication[]>([]);

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.searchQuery.set(params['q'] || '');
      this.filterDocType.set((params['docType'] as InvoiceDocType) || '');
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
      docType: this.filterDocType() || undefined,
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
      const isCn = inv.docType === 'CREDIT_NOTE';
      if (inv.status === 'DRAFT') {
        draftCount++;
      }
      if (inv.status !== 'VOID' && inv.status !== 'PAID') {
        const bal = inv.balanceDue || 0;
        unpaidTotal += isCn ? -bal : bal;
      }
      if (!isCn) {
        const isPastDue = inv.dueDate && inv.dueDate < today && (inv.balanceDue || 0) > 0;
        if (inv.status === 'OVERDUE' || isPastDue) {
          overdueTotal += inv.balanceDue || 0;
        }
        if (inv.invoiceDate && inv.invoiceDate.startsWith(currentYearMonth)) {
          paidThisMonthTotal += inv.amountPaid || 0;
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
    this.creditNoteApplications.set([]);
    this.showDetailModal.set(true);
    if (invoice.docType === 'CREDIT_NOTE' && invoice.status !== 'DRAFT') {
      this.invoiceService.getCreditNoteRefunds(invoice.id).subscribe({
        next: list => this.creditNoteRefunds.set(list),
        error: () => this.creditNoteRefunds.set([])
      });
    }
    if (invoice.status !== 'DRAFT') {
      this.invoiceService.getCreditNoteApplications(invoice.id).subscribe({
        next: list => this.creditNoteApplications.set(list),
        error: () => this.creditNoteApplications.set([])
      });
    }
  }

  closeDetailModal(): void {
    this.showDetailModal.set(false);
    this.selectedInvoice.set(null);
    this.creditNoteRefunds.set([]);
    this.creditNoteApplications.set([]);
  }

  openApplyModal(cn: Invoice, event?: Event): void {
    if (event) event.stopPropagation();
    this.applyTargetCn.set(cn);
    this.applyInvoiceId.set(null);
    this.applyDate.set(new Date().toISOString().substring(0, 10));
    this.applyAmount.set(Number(cn.balanceDue || 0));
    this.applyNotes.set('');
    this.openCustomerInvoices.set([]);
    this.showApplyModal.set(true);

    this.invoiceService.getInvoices({ customerId: cn.customerId, docType: 'INVOICE', size: 100 }).subscribe({
      next: page => {
        const openInvs = page.content.filter(
          inv => inv.status !== 'DRAFT' && inv.status !== 'VOID' && inv.status !== 'PAID' && (inv.balanceDue || 0) > 0
        );
        this.openCustomerInvoices.set(openInvs);
        const preferred = cn.originalInvoiceId
          ? openInvs.find(i => i.id === cn.originalInvoiceId)
          : openInvs[0];
        if (preferred) {
          this.applyInvoiceId.set(preferred.id);
          this.applyAmount.set(Math.min(Number(cn.balanceDue || 0), Number(preferred.balanceDue || 0)));
        }
      }
    });
  }

  onApplyInvoicePicked(inv: Invoice | null): void {
    const cn = this.applyTargetCn();
    if (cn && inv) {
      this.applyAmount.set(Math.min(Number(cn.balanceDue || 0), Number(inv.balanceDue || 0)));
    }
  }

  getApplyMaxAmount(): number {
    const cn = this.applyTargetCn();
    const invId = this.applyInvoiceId();
    const inv = this.openCustomerInvoices().find(i => i.id === invId);
    if (!cn || !inv) return Number(cn?.balanceDue || 0);
    return Math.min(Number(cn.balanceDue || 0), Number(inv.balanceDue || 0));
  }

  closeApplyModal(): void {
    this.showApplyModal.set(false);
    this.applyTargetCn.set(null);
  }

  confirmApply(): void {
    const cn = this.applyTargetCn();
    const invoiceId = this.applyInvoiceId();
    const amount = Number(this.applyAmount());
    if (!cn || !invoiceId || amount <= 0) return;

    this.applying.set(true);
    this.invoiceService.applyCreditNote(cn.id, {
      invoiceId,
      appliedDate: this.applyDate(),
      amount,
      notes: this.applyNotes().trim() || undefined
    }).subscribe({
      next: updated => {
        this.applying.set(false);
        this.notificationService.success(
          `Applied ${amount.toFixed(2)} ${updated.currencyCode} from ${updated.invoiceNo} to invoice.`
        );
        this.closeApplyModal();
        this.loadInvoices();
        const sel = this.selectedInvoice();
        if (sel && sel.id === updated.id) {
          this.selectedInvoice.set(updated);
          this.invoiceService.getCreditNoteApplications(updated.id).subscribe({
            next: list => this.creditNoteApplications.set(list)
          });
        }
      },
      error: () => {
        this.applying.set(false);
      }
    });
  }

  unapplyCreditNote(app: CreditNoteApplication): void {
    const sel = this.selectedInvoice();
    if (!sel) return;
    this.invoiceService.unapplyCreditNote(sel.id, app.id).subscribe({
      next: updated => {
        this.notificationService.success(`Unapplied ${app.amount.toFixed(2)} (${app.creditNoteNo} ↔ ${app.invoiceNo}).`);
        this.selectedInvoice.set(updated);
        this.loadInvoices();
        this.invoiceService.getCreditNoteApplications(updated.id).subscribe({
          next: list => this.creditNoteApplications.set(list)
        });
      }
    });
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
      case 'WARNING':
      case 'PENDING_RECONCILIATION':
        return 'zatca-warning';
      case 'REJECTED': return 'zatca-rejected';
      default: return 'zatca-not-submitted';
    }
  }
}

