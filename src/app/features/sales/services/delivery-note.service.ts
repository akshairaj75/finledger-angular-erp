import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ConvertToInvoiceResponse } from '../../../core/models/crm.model';
import { DeliveryNote, DeliveryNoteRequest, DeliveryNoteStatus } from '../../../core/models/delivery-note.model';
import { Page } from '../../../core/models/page.model';

@Injectable({
  providedIn: 'root'
})
export class DeliveryNoteService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/delivery-notes`;

  list(query: { status?: DeliveryNoteStatus | ''; search?: string; page?: number; size?: number } = {}): Observable<Page<DeliveryNote>> {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.search) params = params.set('search', query.search);
    if (query.page !== undefined) params = params.set('page', query.page.toString());
    if (query.size !== undefined) params = params.set('size', query.size.toString());
    return this.http.get<Page<DeliveryNote>>(this.base, { params });
  }

  getById(id: number): Observable<DeliveryNote> {
    return this.http.get<DeliveryNote>(`${this.base}/${id}`);
  }

  createFromQuotation(quotationId: number): Observable<DeliveryNote> {
    return this.http.post<DeliveryNote>(`${this.base}/from-quotation/${quotationId}`, {});
  }

  update(id: number, request: DeliveryNoteRequest): Observable<DeliveryNote> {
    return this.http.put<DeliveryNote>(`${this.base}/${id}`, request);
  }

  dispatch(id: number, createBackorder = false): Observable<DeliveryNote> {
    let params = new HttpParams();
    if (createBackorder) params = params.set('createBackorder', 'true');
    return this.http.post<DeliveryNote>(`${this.base}/${id}/dispatch`, {}, { params });
  }

  convertToInvoice(id: number, invoiceDate?: string, dueDate?: string, notes?: string): Observable<ConvertToInvoiceResponse> {
    let params = new HttpParams();
    if (invoiceDate) params = params.set('invoiceDate', invoiceDate);
    if (dueDate) params = params.set('dueDate', dueDate);
    if (notes && notes.trim()) params = params.set('notes', notes.trim());
    return this.http.post<ConvertToInvoiceResponse>(`${this.base}/${id}/convert-to-invoice`, {}, { params });
  }

  voidDeliveryNote(id: number, reason?: string): Observable<DeliveryNote> {
    let params = new HttpParams();
    if (reason) params = params.set('reason', reason);
    return this.http.post<DeliveryNote>(`${this.base}/${id}/void`, {}, { params });
  }

  getPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/pdf`, { responseType: 'blob' });
  }
}

