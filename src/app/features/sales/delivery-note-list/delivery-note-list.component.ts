import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DeliveryNote, DeliveryNoteStatus } from '../../../core/models/delivery-note.model';
import { Page } from '../../../core/models/page.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { DeliveryNoteService } from '../services/delivery-note.service';

@Component({
  selector: 'app-delivery-note-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  template: `
    <div class="dn-page">
      <div class="page-header">
        <div>
          <h2>🚚 {{ 'sales.deliveryNotesTitle' | translate }}</h2>
          <p class="subtitle">{{ 'sales.deliveryNotesSubtitle' | translate }}</p>
        </div>
        <a routerLink="/crm/quotations/new" class="btn btn-outline">{{ 'sales.fromQuotationBtn' | translate }}</a>
      </div>

      <div class="card filter-bar">
        <input
          type="text"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="load(0)"
          [placeholder]="'sales.searchDeliveryPlaceholder' | translate"
          class="input"
        />
        <select [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event); load(0)" class="input">
          <option value="">{{ 'common.allStatuses' | translate }}</option>
          <option value="DRAFT">DRAFT</option>
          <option value="DISPATCHED">DISPATCHED</option>
          <option value="INVOICED">INVOICED</option>
          <option value="VOID">VOID</option>
        </select>
        <button type="button" class="btn btn-primary" (click)="load(0)">{{ 'common.filter' | translate }}</button>
      </div>

      <div class="card">
        <div *ngIf="loading()" class="empty-state">{{ 'sales.loadingDeliveryNotes' | translate }}</div>
        <table *ngIf="!loading() && pageData().content.length > 0" class="data-table">
          <thead>
            <tr>
              <th>{{ 'sales.deliveryNumber' | translate }}</th>
              <th>{{ 'common.date' | translate }}</th>
              <th>{{ 'sales.customer' | translate }}</th>
              <th>{{ 'sales.quotation' | translate }}</th>
              <th>{{ 'sales.warehouse' | translate }}</th>
              <th>{{ 'common.status' | translate }}</th>
              <th>{{ 'sales.invoice' | translate }}</th>
              <th class="text-right">{{ 'common.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let dn of pageData().content">
              <td class="font-mono font-bold">
                <a [routerLink]="['/sales/delivery-notes', dn.id]" class="link">{{ dn.deliveryNo }}</a>
              </td>
              <td>{{ dn.deliveryDate }}</td>
              <td>{{ dn.customerName || ('#' + dn.customerId) }}</td>
              <td>
                <a *ngIf="dn.quotationId" [routerLink]="['/crm/quotations', dn.quotationId]" class="link">
                  {{ dn.quotationNo || ('#' + dn.quotationId) }}
                </a>
                <span *ngIf="!dn.quotationId">-</span>
              </td>
              <td>{{ dn.warehouseName || '-' }}</td>
              <td>
                <span class="pill" [ngClass]="'pill-' + dn.status">{{ dn.status }}</span>
                <span *ngIf="dn.status === 'DRAFT' && dn.stockStatus === 'READY'" class="stock-badge stock-ready">{{ 'sales.ready' | translate }}</span>
                <span *ngIf="dn.status === 'DRAFT' && dn.stockStatus === 'SHORTAGE'" class="stock-badge stock-shortage">{{ 'sales.shortage' | translate }}</span>
                <span *ngIf="dn.parentDeliveryNoteId" class="bo-tag">{{ 'sales.backorder' | translate }}</span>
              </td>
              <td>
                <a *ngIf="dn.invoiceNo" [routerLink]="['/sales/invoices']" [queryParams]="{ q: dn.invoiceNo }" class="link">
                  {{ dn.invoiceNo }}
                </a>
                <span *ngIf="!dn.invoiceNo">-</span>
              </td>
              <td class="text-right">
                <a [routerLink]="['/sales/delivery-notes', dn.id]" class="btn btn-sm btn-outline">{{ 'sales.open' | translate }}</a>
              </td>
            </tr>
          </tbody>
        </table>
        <div *ngIf="!loading() && pageData().content.length === 0" class="empty-state">
          {{ 'sales.emptyDeliveryNotes' | translate }}
        </div>
      </div>
    </div>
  `,
  styles: [`
    .dn-page { padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
    .page-header h2 { margin: 0; font-size: 1.4rem; color: #0f172a; }
    .subtitle { margin: 0.2rem 0 0; color: #64748b; font-size: 0.875rem; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1rem; overflow-x: auto; }
    .filter-bar { display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
    .input { padding: 0.48rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.875rem; }
    .data-table { width: 100%; border-collapse: collapse; min-width: 680px; }
    .data-table th { text-align: start; padding: 0.6rem; font-size: 0.75rem; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    .data-table td { padding: 0.65rem 0.6rem; font-size: 0.86rem; border-bottom: 1px solid #f1f5f9; }
    .text-right { text-align: end; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .font-bold { font-weight: 700; }
    .link { color: #2563eb; text-decoration: none; font-weight: 600; }
    .link:hover { text-decoration: underline; }
    .pill { padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .pill-DRAFT { background: #f1f5f9; color: #475569; }
    .pill-DISPATCHED { background: #dbeafe; color: #1d4ed8; }
    .pill-INVOICED { background: #dcfce7; color: #166534; }
    .pill-VOID { background: #fee2e2; color: #991b1b; }
    .stock-badge { display: inline-block; margin-inline-start: 0.35rem; padding: 0.12rem 0.45rem; border-radius: 999px; font-size: 0.68rem; font-weight: 700; }
    .stock-ready { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .stock-shortage { background: #fef3c7; color: #b45309; border: 1px solid #fcd34d; }
    .bo-tag { display: inline-block; margin-inline-start: 0.35rem; padding: 0.12rem 0.45rem; border-radius: 999px; font-size: 0.68rem; font-weight: 600; background: #eff6ff; color: #1d4ed8; }
    .empty-state { padding: 2rem; text-align: center; color: #64748b; }
  `]
})
export class DeliveryNoteListComponent implements OnInit {
  private dnService = inject(DeliveryNoteService);
  private notification = inject(NotificationService);

  pageData = signal<Page<DeliveryNote>>({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  loading = signal(true);
  search = signal('');
  statusFilter = signal<DeliveryNoteStatus | ''>('');

  ngOnInit(): void {
    this.load(0);
  }

  load(page: number): void {
    this.loading.set(true);
    this.dnService.list({ status: this.statusFilter(), search: this.search().trim() || undefined, page, size: 20 }).subscribe({
      next: res => {
        this.pageData.set(res);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notification.error('Failed to load delivery notes');
      }
    });
  }
}

