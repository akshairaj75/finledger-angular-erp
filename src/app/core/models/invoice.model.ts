export type InvoiceDocType = 'INVOICE' | 'CREDIT_NOTE';
export type ZatcaInvoiceType = 'STANDARD' | 'SIMPLIFIED';
export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'VOID';
export type ZatcaStatus = 'NOT_SUBMITTED' | 'CLEARED' | 'REPORTED' | 'WARNING' | 'REJECTED' | 'PENDING_RECONCILIATION';

export interface InvoiceLine {
  id?: number;
  lineNo?: number;
  itemId?: number;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPct?: number;
  taxRateId?: number;
  taxAmount?: number;
  lineTotal?: number;
  accountId: number;
  warehouseId?: number;
  unitCost?: number;
  costCenterId?: number;
  originalInvoiceLineId?: number;
}

export interface Invoice {
  id: number;
  companyId: number;
  invoiceNo: string;
  docType: InvoiceDocType;
  customerId: number;
  customerName: string;
  customerCode: string;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  exchangeRate: number;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
  notes?: string;
  quotationId?: number;
  salespersonUserId?: number;
  journalEntryId?: number;
  zatcaUuid?: string;
  zatcaInvoiceType?: ZatcaInvoiceType;
  zatcaStatus?: ZatcaStatus;
  zatcaError?: string;
  zatcaQrCode?: string;
  originalInvoiceId?: number;
  originalInvoiceNo?: string;
  returnReason?: string;
  restockInventory?: boolean;
  lines: InvoiceLine[];
}

export interface InvoiceLineRequest {
  lineNo?: number;
  itemId?: number;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPct?: number;
  taxRateId?: number;
  accountId: number;
  warehouseId?: number;
  costCenterId?: number;
  originalInvoiceLineId?: number;
}

export interface InvoiceRequest {
  docType?: InvoiceDocType;
  zatcaInvoiceType?: ZatcaInvoiceType;
  customerId: number;
  invoiceDate: string;
  dueDate?: string;
  currencyCode?: string;
  exchangeRate?: number;
  notes?: string;
  quotationId?: number;
  salespersonUserId?: number;
  lines: InvoiceLineRequest[];
  send?: boolean;
  originalInvoiceId?: number;
  returnReason?: string;
  restockInventory?: boolean;
}

export interface ReturnableInvoiceLine {
  originalInvoiceLineId: number;
  lineNo: number;
  itemId?: number;
  description: string;
  originalQty: number;
  creditedQty: number;
  remainingQty: number;
  unitPrice: number;
  discountPct?: number;
  taxRateId?: number;
  accountId: number;
  warehouseId?: number;
  unitCost?: number;
  costCenterId?: number;
}

export interface InvoiceQuery {
  page?: number;
  size?: number;
  from?: string;
  to?: string;
  status?: InvoiceStatus;
  docType?: InvoiceDocType;
  customerId?: number;
  q?: string;
}

export interface OpenInvoice {
  id: number;
  invoiceNo: string;
  docType: InvoiceDocType;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export type RefundPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHEQUE';

export interface RefundCreditNoteRequest {
  bankAccountId: number;
  refundDate: string;
  amount: number;
  paymentMethod: RefundPaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ApplyCreditNoteRequest {
  invoiceId: number;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface CreditNoteApplication {
  id: number;
  creditNoteId: number;
  creditNoteNo: string;
  invoiceId: number;
  invoiceNo: string;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface CreditNoteRefund {
  id: number;
  creditNoteId: number;
  bankAccountId: number;
  bankAccountName?: string;
  journalEntryId: number;
  refundDate: string;
  amount: number;
  paymentMethod: RefundPaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ApplyCreditNoteRequest {
  invoiceId: number;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface CreditNoteApplication {
  id: number;
  creditNoteId: number;
  creditNoteNo: string;
  invoiceId: number;
  invoiceNo: string;
  appliedDate: string;
  amount: number;
  notes?: string;
}
