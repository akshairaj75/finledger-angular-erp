export type BillDocType = 'BILL' | 'DEBIT_NOTE';
export type BillStatus = 'DRAFT' | 'APPROVED' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'VOID';

export interface BillLine {
  id?: number;
  lineNo?: number;
  itemId?: number;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRateId?: number;
  taxAmount?: number;
  lineTotal?: number;
  accountId: number;
  warehouseId?: number;
  costCenterId?: number;
  originalBillLineId?: number;
}

export interface Bill {
  id: number;
  companyId: number;
  billNo: string;
  vendorInvoiceNo?: string;
  docType: BillDocType;
  vendorId: number;
  vendorName: string;
  vendorCode: string;
  billDate: string;
  dueDate: string;
  currencyCode: string;
  exchangeRate: number;
  subtotal: number;
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  status: BillStatus;
  notes?: string;
  journalEntryId?: number;
  originalBillId?: number;
  originalBillNo?: string;
  returnReason?: string;
  returnInventory?: boolean;
  lines: BillLine[];
}

export interface BillLineRequest {
  lineNo?: number;
  itemId?: number;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRateId?: number;
  accountId: number;
  warehouseId?: number;
  costCenterId?: number;
  originalBillLineId?: number;
}

export interface BillRequest {
  docType?: BillDocType;
  vendorInvoiceNo?: string;
  vendorId: number;
  billDate: string;
  dueDate?: string;
  currencyCode?: string;
  exchangeRate?: number;
  notes?: string;
  lines: BillLineRequest[];
  originalBillId?: number;
  returnReason?: string;
  returnInventory?: boolean;
}

export interface BillQuery {
  page?: number;
  size?: number;
  vendorId?: number;
  docType?: BillDocType;
  status?: BillStatus;
  from?: string;
  to?: string;
  q?: string;
}

export interface OpenBill {
  id: number;
  billNo: string;
  vendorInvoiceNo?: string;
  billDate: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export type RefundPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHEQUE';

export interface ReturnableBillLine {
  originalBillLineId: number;
  lineNo: number;
  itemId?: number;
  accountId: number;
  warehouseId?: number;
  description: string;
  originalQty: number;
  returnedQty: number;
  remainingQty: number;
  unitPrice: number;
  taxRateId?: number;
  costCenterId?: number;
}

export interface RefundDebitNoteRequest {
  bankAccountId: number;
  refundDate: string;
  amount: number;
  paymentMethod: RefundPaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ApplyDebitNoteRequest {
  billId: number;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface DebitNoteApplication {
  id: number;
  debitNoteId: number;
  debitNoteNo: string;
  billId: number;
  billNo: string;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface DebitNoteRefund {
  id: number;
  debitNoteId: number;
  bankAccountId: number;
  bankAccountName?: string;
  journalEntryId: number;
  refundDate: string;
  amount: number;
  paymentMethod: RefundPaymentMethod;
  reference?: string;
  notes?: string;
}

export interface ApplyDebitNoteRequest {
  billId: number;
  appliedDate: string;
  amount: number;
  notes?: string;
}

export interface DebitNoteApplication {
  id: number;
  debitNoteId: number;
  debitNoteNo: string;
  billId: number;
  billNo: string;
  appliedDate: string;
  amount: number;
  notes?: string;
}

