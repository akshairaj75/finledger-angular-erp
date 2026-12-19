export type DeliveryNoteStatus = 'DRAFT' | 'DISPATCHED' | 'INVOICED' | 'VOID';

export interface DeliveryNoteLine {
  id?: number;
  lineNo: number;
  quotationLineId?: number;
  itemId?: number;
  itemSku?: string;
  itemUnit?: string;
  description: string;
  quantity: number;
  unitCost?: number;
  warehouseId?: number;
  quotedQuantity?: number;
}

export interface DeliveryNote {
  id: number;
  companyId: number;
  deliveryNo: string;
  quotationId?: number;
  quotationNo?: string;
  customerId: number;
  customerName?: string;
  customerCode?: string;
  warehouseId?: number;
  warehouseName?: string;
  deliveryDate: string;
  status: DeliveryNoteStatus;
  driverName?: string;
  vehicleNo?: string;
  shippingAddress?: string;
  notes?: string;
  journalEntryId?: number;
  invoiceId?: number;
  invoiceNo?: string;
  parentDeliveryNoteId?: number;
  stockStatus?: 'READY' | 'SHORTAGE' | null;
  lines: DeliveryNoteLine[];
}

export interface DeliveryNoteLineRequest {
  lineNo?: number;
  quotationLineId?: number;
  itemId?: number;
  description: string;
  quantity: number;
  warehouseId?: number;
}

export interface DeliveryNoteRequest {
  deliveryDate: string;
  warehouseId?: number;
  driverName?: string;
  vehicleNo?: string;
  shippingAddress?: string;
  notes?: string;
  lines: DeliveryNoteLineRequest[];
}

