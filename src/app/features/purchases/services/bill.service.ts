import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApplyDebitNoteRequest, Bill, BillQuery, BillRequest, DebitNoteApplication, DebitNoteRefund, RefundDebitNoteRequest, ReturnableBillLine } from '../../../core/models/bill.model';
import { Page } from '../../../core/models/page.model';

@Injectable({
  providedIn: 'root'
})
export class BillService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/bills`;

  getBills(query?: BillQuery): Observable<Page<Bill>> {
    let params = new HttpParams();
    if (query) {
      if (query.page !== undefined) params = params.set('page', query.page.toString());
      if (query.size !== undefined) params = params.set('size', query.size.toString());
      if (query.vendorId !== undefined) params = params.set('vendorId', query.vendorId.toString());
      if (query.status) params = params.set('status', query.status);
      if (query.docType) params = params.set('docType', query.docType);
      if (query.from) params = params.set('from', query.from);
      if (query.to) params = params.set('to', query.to);
      if (query.q && query.q.trim()) params = params.set('q', query.q.trim());
    }
    return this.http.get<Page<Bill>>(this.base, { params });
  }

  getBillById(id: number): Observable<Bill> {
    return this.http.get<Bill>(`${this.base}/${id}`);
  }

  createBill(request: BillRequest): Observable<Bill> {
    return this.http.post<Bill>(this.base, request);
  }

  updateBill(id: number, request: BillRequest): Observable<Bill> {
    return this.http.put<Bill>(`${this.base}/${id}`, request);
  }

  approveBill(id: number): Observable<Bill> {
    return this.http.post<Bill>(`${this.base}/${id}/approve`, {});
  }

  voidBill(id: number, reason?: string): Observable<Bill> {
    const params = new HttpParams().set('reason', reason || 'Voided by user');
    return this.http.post<Bill>(`${this.base}/${id}/void`, {}, { params });
  }

  getReturnableLines(id: number): Observable<ReturnableBillLine[]> {
    return this.http.get<ReturnableBillLine[]>(`${this.base}/${id}/returnable-lines`);
  }

  refundDebitNote(id: number, request: RefundDebitNoteRequest): Observable<Bill> {
    return this.http.post<Bill>(`${this.base}/${id}/refund`, request);
  }

  getDebitNoteRefunds(id: number): Observable<DebitNoteRefund[]> {
    return this.http.get<DebitNoteRefund[]>(`${this.base}/${id}/refunds`);
  }

  applyDebitNote(id: number, request: ApplyDebitNoteRequest): Observable<Bill> {
    return this.http.post<Bill>(`${this.base}/${id}/apply`, request);
  }

  getDebitNoteApplications(id: number): Observable<DebitNoteApplication[]> {
    return this.http.get<DebitNoteApplication[]>(`${this.base}/${id}/applications`);
  }

  unapplyDebitNote(id: number, applicationId: number): Observable<Bill> {
    return this.http.delete<Bill>(`${this.base}/${id}/applications/${applicationId}`);
  }
}

