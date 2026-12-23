
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { switchMap } from 'rxjs';
import { DeliveryNote, DeliveryNoteRequest } from '../../../core/models/delivery-note.model';
import { StockBalance, Warehouse } from '../../../core/models/inventory.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { NotificationService } from '../../../core/services/notification.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import { DeliveryNoteService } from '../services/delivery-note.service';

@Component({
  selector: 'app-delivery-note-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, TranslatePipe],
  template: `
    <div class="dn-page">
      <div class="page-header">
        <div>
          <div class="title-row">
            <h2>{{ dn() ? (('sales.deliveryNote' | translate) + ' ' + dn()!.deliveryNo) : ('sales.deliveryNote' | translate) }}</h2>
            <span *ngIf="dn() as d" class="pill" [ngClass]="'pill-' + d.status">{{ d.status }}</span>
          </div>
          <p class="subtitle" *ngIf="dn() as d">
            {{ 'sales.customer' | translate }}: <strong>{{ d.customerName || ('#' + d.customerId) }}</strong>
            <span *ngIf="d.quotationNo"> · {{ 'sales.fromQuotation' | translate }} <a [routerLink]="['/crm/quotations', d.quotationId]" class="link">{{ d.quotationNo }}</a></span>
          </p>
        </div>

        <div class="actions">
          <a routerLink="/sales/delivery-notes" class="btn btn-outline">{{ 'sales.allDeliveryNotes' | translate }}</a>
          <button *ngIf="dn()" type="button" class="btn btn-outline" (click)="downloadPdf()">📄 {{ 'sales.pdf' | translate }}</button>
          <button *ngIf="dn()?.status === 'DRAFT'" type="button" class="btn btn-outline" [disabled]="busy()" (click)="save()">💾 {{ 'common.save' | translate }}</button>
          <button *ngIf="dn()?.status === 'DRAFT'" type="button" class="btn btn-primary" [disabled]="busy()" (click)="dispatch()">🚚 {{ 'sales.dispatchStock' | translate }}</button>
          <button *ngIf="dn()?.status === 'DISPATCHED'" type="button" class="btn btn-success" [disabled]="busy()" (click)="openConvertModal()">⚡ {{ 'sales.convertToInvoiceBtn' | translate }}</button>
          <button *ngIf="dn()?.status === 'DRAFT' || dn()?.status === 'DISPATCHED'" type="button" class="btn btn-danger-outline" [disabled]="busy()" (click)="voidDn()">{{ 'common.void' | translate }}</button>
        </div>
      </div>

      <div *ngIf="dn()?.parentDeliveryNoteId" class="banner banner-info">
        <span>📦 {{ 'sales.backorderBanner' | translate }} <strong>#{{ dn()?.parentDeliveryNoteId }}</strong>.</span>
        <a [routerLink]="['/sales/delivery-notes', dn()?.parentDeliveryNoteId]" class="btn btn-sm btn-outline">{{ 'sales.viewOriginalDn' | translate }}</a>
      </div>

      <div *ngIf="dn()?.status === 'DRAFT' && hasAnyShortage()" class="banner banner-warn">
        <div>
          <strong>⚠️ {{ 'sales.insufficientStockTitle' | translate }}</strong>
          <div class="banner-detail" *ngIf="canSplitAndDispatchAvailable()">
            {{ 'sales.insufficientStockSplitHint' | translate }}
          </div>
          <div class="banner-detail" *ngIf="!canSplitAndDispatchAvailable()">
            {{ 'sales.insufficientStockWaitHint' | translate }}
          </div>
        </div>
        <button *ngIf="canSplitAndDispatchAvailable()" type="button" class="btn btn-sm btn-warn" [disabled]="busy()" (click)="dispatchWithBackorder()">
          🚚 {{ 'sales.dispatchAvailableBackorder' | translate }}
        </button>
      </div>

      <div *ngIf="dn()?.invoiceId" class="banner">
        <span>🎉 {{ 'sales.dnInvoicedBanner' | translate }} <strong>{{ dn()?.invoiceNo || ('#' + dn()?.invoiceId) }}</strong> {{ 'sales.dnInvoicedCogsNote' | translate }}</span>
        <a [routerLink]="['/sales/invoices']" [queryParams]="{ q: dn()?.invoiceNo }" class="btn btn-sm btn-primary">{{ 'sales.viewInvoice' | translate }}</a>
      </div>

      <div *ngIf="loading()" class="card">{{ 'sales.loadingDeliveryNote' | translate }}</div>

      <form *ngIf="!loading() && dn()" [formGroup]="form" class="dn-form">
        <div class="card grid-3">
          <label class="field">
            <span>{{ 'sales.deliveryDate' | translate }}</span>
            <input type="date" formControlName="deliveryDate" class="input" [readonly]="dn()?.status !== 'DRAFT'" />
          </label>
          <label class="field">
            <span>{{ 'sales.warehouse' | translate }}</span>
            <select formControlName="warehouseId" class="input" [disabled]="dn()?.status !== 'DRAFT'">
              <option [ngValue]="null">{{ 'sales.defaultWarehouse' | translate }}</option>
              <option *ngFor="let w of warehouses()" [ngValue]="w.id">{{ w.code }} - {{ w.name }}</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'sales.driverName' | translate }}</span>
            <input type="text" formControlName="driverName" class="input" [placeholder]="'sales.driverNamePlaceholder' | translate" [readonly]="dn()?.status !== 'DRAFT'" />
          </label>
          <label class="field">
            <span>{{ 'sales.vehicleNo' | translate }}</span>
            <input type="text" formControlName="vehicleNo" class="input" [placeholder]="'sales.vehicleNoPlaceholder' | translate" [readonly]="dn()?.status !== 'DRAFT'" />
          </label>
          <label class="field span-2">
            <span>{{ 'sales.shippingAddress' | translate }}</span>
            <input type="text" formControlName="shippingAddress" class="input" [placeholder]="'sales.shippingAddressPlaceholder' | translate" [readonly]="dn()?.status !== 'DRAFT'" />
          </label>
          <label class="field span-3">
            <span>{{ 'common.notes' | translate }}</span>
            <input type="text" formControlName="notes" class="input" [placeholder]="'sales.deliveryNotesPlaceholder' | translate" [readonly]="dn()?.status !== 'DRAFT'" />
          </label>
        </div>

        <div class="card">
          <h3>{{ 'sales.dispatchedItems' | translate }}</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{{ 'common.description' | translate }}</th>
                <th class="text-right" style="width: 170px;">{{ 'sales.warehouseStock' | translate }}</th>
                <th class="text-right" style="width: 120px;">{{ 'sales.quoted' | translate }}</th>
                <th class="text-right" style="width: 160px;">{{ 'common.quantity' | translate }}</th>
              </tr>
            </thead>
            <tbody formArrayName="lines">
              <tr *ngFor="let line of linesArray.controls; let i = index" [formGroupName]="i">
                <td>{{ i + 1 }}</td>
                <td>
                  <input type="text" formControlName="description" class="input full" [readonly]="dn()?.status !== 'DRAFT'" />
                </td>
                <td class="text-right">
                  <ng-container *ngIf="line.get('itemId')?.value; else serviceLineTpl">
                    <span class="stock-pill" [class.stock-low]="isLineOverStock(i)">
                      {{ 'sales.onHand' | translate }} {{ getLineOnHand(i) | number:'1.0-2' }}
                    </span>
                    <div *ngIf="dn()?.status === 'DRAFT' && isLineOverStock(i)" class="shortage-text">
                      {{ 'sales.shortBy' | translate }} {{ getLineShortage(i) | number:'1.0-2' }}
                    </div>
                  </ng-container>
                  <ng-template #serviceLineTpl><span class="muted">N/A</span></ng-template>
                </td>
                <td class="text-right">
                  <ng-container *ngIf="line.get('quotedQuantity')?.value != null; else noQuoteTpl">
                    <span class="quoted-pill">{{ line.get('quotedQuantity')?.value | number:'1.0-2' }}</span>
                  </ng-container>
                  <ng-template #noQuoteTpl><span class="muted">-</span></ng-template>
                </td>
                <td class="text-right">
                  <input type="number" step="0.01" min="0.0001"
                         [attr.max]="line.get('quotedQuantity')?.value ?? null"
                         formControlName="quantity"
                         class="input text-right"
                         [class.input-invalid]="line.get('quantity')?.errors?.['max']"
                         [readonly]="dn()?.status !== 'DRAFT'" />
                  <div *ngIf="line.get('quantity')?.errors?.['max']" class="field-error">
                    {{ 'sales.max' | translate }} {{ line.get('quotedQuantity')?.value | number:'1.0-2' }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </form>

      <div *ngIf="showConvertModal()" class="modal-backdrop" (click)="closeConvertModal()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <h3>{{ 'sales.convertToInvoiceBtn' | translate }}</h3>
          <p class="modal-subtitle">
            {{ 'sales.convertModalSubtitle' | translate }} <strong>{{ dn()?.deliveryNo }}</strong>.
            {{ 'sales.convertDraftEditableHint' | translate }}
          </p>
          <label class="field">
            <span>{{ 'sales.invoiceDateRequired' | translate }}</span>
            <input type="date" class="input" [value]="convertInvoiceDate()" (input)="convertInvoiceDate.set($any($event.target).value)" />
          </label>
          <div class="dispatch-hint" *ngIf="dn()?.deliveryDate as dDate">
            <span>{{ 'sales.dispatchedLabel' | translate }} <strong>{{ dDate }}</strong></span>
            <button type="button" class="btn-link" (click)="convertInvoiceDate.set(dDate)">{{ 'sales.useDispatchDate' | translate }}</button>
            <button type="button" class="btn-link" (click)="convertInvoiceDate.set(todayIso())">{{ 'sales.useToday' | translate }}</button>
          </div>
          <label class="field">
            <span>{{ 'sales.dueDateOptional' | translate }}</span>
            <input type="date" class="input" [value]="convertDueDate()" (input)="convertDueDate.set($any($event.target).value)" />
          </label>
          <div class="dispatch-hint">
            <span>{{ 'sales.dueDateBlankHint' | translate }}</span>
          </div>
          <label class="field">
            <span>{{ 'sales.notesPaymentTermsOptional' | translate }}</span>
            <textarea class="input" rows="3" [value]="convertNotes()" (input)="convertNotes.set($any($event.target).value)" [placeholder]="'sales.notesPaymentTermsPlaceholder' | translate"></textarea>
          </label>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" [disabled]="busy()" (click)="closeConvertModal()">{{ 'common.cancel' | translate }}</button>
            <button type="button" class="btn btn-success" [disabled]="busy() || !convertInvoiceDate()" (click)="confirmConvertToInvoice()">{{ 'sales.createDraftInvoice' | translate }}</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .dn-page { padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 0.75rem; }
    .title-row { display: flex; align-items: center; gap: 0.65rem; }
    .title-row h2 { margin: 0; font-size: 1.4rem; color: #0f172a; }
    .subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.875rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .banner { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 0.85rem 1rem; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
    .banner-info { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
    .banner-warn { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
    .banner-detail { font-size: 0.82rem; margin-top: 0.15rem; font-weight: 400; }
    .btn-warn { background: #d97706; color: #fff; border: none; padding: 0.4rem 0.8rem; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .shortage-text { margin-top: 0.2rem; font-size: 0.72rem; font-weight: 700; color: #b91c1c; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1.15rem; }
    .card h3 { margin: 0 0 0.85rem; font-size: 1rem; color: #0f172a; }
    .dn-form { display: flex; flex-direction: column; gap: 1rem; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.85rem; }
    .span-2 { grid-column: span 2; }
    .span-3 { grid-column: span 3; }
    @media (max-width: 768px) { .grid-3 { grid-template-columns: 1fr; } .span-2, .span-3 { grid-column: span 1; } }
    .field { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.8rem; font-weight: 600; color: #334155; }
    .input { padding: 0.48rem 0.7rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.875rem; }
    .input.full { width: 100%; }
    .data-table { width: 100%; border-collapse: collapse; }
    .data-table th { text-align: start; padding: 0.6rem; font-size: 0.75rem; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    .data-table td { padding: 0.6rem; border-bottom: 1px solid #f1f5f9; }
    .text-right { text-align: end; }
    .link { color: #2563eb; font-weight: 600; text-decoration: none; }
    .pill { padding: 0.2rem 0.65rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .pill-DRAFT { background: #f1f5f9; color: #475569; }
    .pill-DISPATCHED { background: #dbeafe; color: #1d4ed8; }
    .pill-INVOICED { background: #dcfce7; color: #166534; }
    .pill-VOID { background: #fee2e2; color: #991b1b; }
    .btn-danger-outline { background: #fff; color: #dc2626; border: 1px solid #fecaca; padding: 0.48rem 0.85rem; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .stock-pill { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 6px; font-size: 0.78rem; font-weight: 600; background: #ecfdf5; color: #065f46; }
    .stock-low { background: #fef2f2; color: #b91c1c; }
    .quoted-pill { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 6px; font-size: 0.78rem; font-weight: 600; background: #eff6ff; color: #1d4ed8; }
    .input-invalid { border-color: #dc2626; }
    .field-error { margin-top: 0.2rem; font-size: 0.72rem; font-weight: 600; color: #dc2626; }
    .muted { color: #94a3b8; font-size: 0.8rem; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 1rem; }
    .modal-card { background: #fff; border-radius: 12px; padding: 1.25rem; width: 100%; max-width: 420px; box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.15); display: flex; flex-direction: column; gap: 0.85rem; }
    .modal-card h3 { margin: 0; font-size: 1.1rem; color: #0f172a; }
    .modal-subtitle { margin: 0; font-size: 0.85rem; color: #64748b; }
    .dispatch-hint { display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem; font-size: 0.8rem; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.5rem 0.75rem; }
    .btn-link { background: none; border: none; padding: 0; color: #2563eb; font-weight: 600; font-size: 0.8rem; cursor: pointer; text-decoration: underline; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.25rem; }
  `]
})
export class DeliveryNoteFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private dnService = inject(DeliveryNoteService);
  private inventoryService = inject(InventoryService);
  private notification = inject(NotificationService);

  dn = signal<DeliveryNote | null>(null);
  warehouses = signal<Warehouse[]>([]);
  stockByItem = signal<Map<number, StockBalance>>(new Map());
  loading = signal(true);
  busy = signal(false);
  showConvertModal = signal(false);
  convertInvoiceDate = signal(this.todayIso());
  convertDueDate = signal('');
  convertNotes = signal('');

  todayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  form: FormGroup = this.fb.group({
    deliveryDate: ['', Validators.required],
    warehouseId: [null as number | null],
    driverName: [''],
    vehicleNo: [''],
    shippingAddress: [''],
    notes: [''],
    lines: this.fb.array([])
  });

  get linesArray(): FormArray {
    return this.form.get('lines') as FormArray;
  }

  ngOnInit(): void {
    this.inventoryService.getWarehouses().subscribe(whs => this.warehouses.set(whs || []));
    this.form.get('warehouseId')?.valueChanges.subscribe(whId => {
      this.loadWarehouseStock(whId ? Number(whId) : undefined);
    });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.load(id);
    } else {
      this.router.navigate(['/sales/delivery-notes']);
    }
  }

  load(id: number): void {
    this.loading.set(true);
    this.dnService.getById(id).subscribe({
      next: d => {
        this.dn.set(d);
        this.form.patchValue({
          deliveryDate: d.deliveryDate,
          warehouseId: d.warehouseId ?? null,
          driverName: d.driverName || '',
          vehicleNo: d.vehicleNo || '',
          shippingAddress: d.shippingAddress || '',
          notes: d.notes || ''
        });
        this.linesArray.clear();
        for (const l of d.lines) {
          const qtyValidators = [Validators.required, Validators.min(0.0001)];
          if (l.quotedQuantity != null) {
            qtyValidators.push(Validators.max(l.quotedQuantity));
          }
          this.linesArray.push(this.fb.group({
            lineNo: [l.lineNo],
            quotationLineId: [l.quotationLineId ?? null],
            itemId: [l.itemId ?? null],
            description: [l.description, Validators.required],
            quotedQuantity: [l.quotedQuantity ?? null],
            quantity: [l.quantity, qtyValidators],
            warehouseId: [l.warehouseId ?? null]
          }));
        }
        this.loading.set(false);
        this.loadWarehouseStock(d.warehouseId ?? undefined);
      },
      error: () => {
        this.loading.set(false);
        this.notification.error('Failed to load delivery note');
      }
    });
  }

  private loadWarehouseStock(warehouseId?: number): void {
    if (!warehouseId) {
      this.stockByItem.set(new Map());
      return;
    }
    this.inventoryService.getStockBalances(warehouseId).subscribe({
      next: list => this.stockByItem.set(new Map((list || []).map(b => [b.itemId, b]))),
      error: () => this.stockByItem.set(new Map())
    });
  }

  getLineOnHand(index: number): number {
    const itemId = this.linesArray.at(index)?.get('itemId')?.value;
    if (!itemId) return 0;
    return this.stockByItem().get(Number(itemId))?.qtyOnHand ?? 0;
  }

  isLineOverStock(index: number): boolean {
    const line = this.linesArray.at(index);
    const itemId = line?.get('itemId')?.value;
    if (!itemId) return false;
    const qty = Number(line.get('quantity')?.value || 0);
    return qty > this.getLineOnHand(index);
  }

  getLineShortage(index: number): number {
    const line = this.linesArray.at(index);
    const qty = Number(line?.get('quantity')?.value || 0);
    return Math.max(0, qty - this.getLineOnHand(index));
  }

  hasAnyShortage(): boolean {
    for (let i = 0; i < this.linesArray.length; i++) {
      if (this.isLineOverStock(i)) return true;
    }
    return false;
  }

  canSplitAndDispatchAvailable(): boolean {
    let anyDispatchable = false;
    for (let i = 0; i < this.linesArray.length; i++) {
      const line = this.linesArray.at(i);
      const itemId = line?.get('itemId')?.value;
      const qty = Number(line?.get('quantity')?.value || 0);
      if (!itemId) {
        if (qty > 0) anyDispatchable = true;
        continue;
      }
      const available = Math.max(0, Math.min(qty, this.getLineOnHand(i)));
      if (available > 0) anyDispatchable = true;
    }
    return anyDispatchable && this.hasAnyShortage();
  }

  dispatchWithBackorder(): void {
    const current = this.dn();
    if (!current || this.busy() || !this.canSplitAndDispatchAvailable()) return;
    if (!confirm('Dispatch available stock now and create a DRAFT Backorder Delivery Note for the remaining items?')) return;

    const v = this.form.getRawValue();
    const dispatchLines = v.lines
      .map((l: any, idx: number) => {
        const requested = Number(l.quantity);
        const qty = l.itemId ? Math.max(0, Math.min(requested, this.getLineOnHand(idx))) : requested;
        return {
          lineNo: l.lineNo || idx + 1,
          quotationLineId: l.quotationLineId || undefined,
          itemId: l.itemId || undefined,
          description: l.description,
          quantity: qty,
          warehouseId: v.warehouseId ? Number(v.warehouseId) : (l.warehouseId || undefined)
        };
      })
      .filter((l: any) => l.quantity > 0);

    if (dispatchLines.length === 0) return;

    const req: DeliveryNoteRequest = {
      deliveryDate: v.deliveryDate,
      warehouseId: v.warehouseId ? Number(v.warehouseId) : undefined,
      driverName: v.driverName || undefined,
      vehicleNo: v.vehicleNo || undefined,
      shippingAddress: v.shippingAddress || undefined,
      notes: v.notes || undefined,
      lines: dispatchLines
    };

    this.busy.set(true);
    this.dnService.update(current.id, req).pipe(
      switchMap(() => this.dnService.dispatch(current.id, true))
    ).subscribe({
      next: updated => {
        this.busy.set(false);
        this.notification.success(`Dispatched available stock on ${updated.deliveryNo}! A DRAFT Backorder was created for the pending items.`);
        this.load(current.id);
      },
      error: err => {
        this.busy.set(false);
        this.notification.error(err?.error?.message || 'Failed to split and dispatch delivery note');
      }
    });
  }

  private buildRequest(): DeliveryNoteRequest {
    const v = this.form.getRawValue();
    return {
      deliveryDate: v.deliveryDate,
      warehouseId: v.warehouseId ? Number(v.warehouseId) : undefined,
      driverName: v.driverName || undefined,
      vehicleNo: v.vehicleNo || undefined,
      shippingAddress: v.shippingAddress || undefined,
      notes: v.notes || undefined,
      lines: v.lines.map((l: any, idx: number) => ({
        lineNo: l.lineNo || idx + 1,
        quotationLineId: l.quotationLineId || undefined,
        itemId: l.itemId || undefined,
        description: l.description,
        quantity: Number(l.quantity),
        warehouseId: v.warehouseId ? Number(v.warehouseId) : (l.warehouseId || undefined)
      }))
    };
  }

  save(): void {
    const current = this.dn();
    if (!current || this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.dnService.update(current.id, this.buildRequest()).subscribe({
      next: updated => {
        this.busy.set(false);
        this.dn.set(updated);
        this.notification.success('Delivery note saved');
      },
      error: err => {
        this.busy.set(false);
        this.notification.error(err?.error?.message || 'Failed to save delivery note');
      }
    });
  }

  dispatch(): void {
    const current = this.dn();
    if (!current || this.form.invalid || this.busy()) return;
    if (!confirm('Dispatch this Delivery Note? Stock will be deducted from the selected warehouse and COGS posted.')) return;
    this.busy.set(true);
    this.dnService.update(current.id, this.buildRequest()).pipe(
      switchMap(() => this.dnService.dispatch(current.id))
    ).subscribe({
      next: updated => {
        this.busy.set(false);
        this.dn.set(updated);
        this.notification.success(`Delivery Note ${updated.deliveryNo} dispatched!`);
      },
      error: err => {
        this.busy.set(false);
        this.notification.error(err?.error?.message || 'Failed to dispatch delivery note');
      }
    });
  }

  openConvertModal(): void {
    const current = this.dn();
    if (!current || this.busy()) return;
    this.convertInvoiceDate.set(this.todayIso());
    this.convertDueDate.set('');
    this.convertNotes.set(current.notes?.trim() || `Converted from Delivery Note ${current.deliveryNo}`);
    this.showConvertModal.set(true);
  }

  closeConvertModal(): void {
    if (this.busy()) return;
    this.showConvertModal.set(false);
  }

  confirmConvertToInvoice(): void {
    const current = this.dn();
    const chosenDate = this.convertInvoiceDate();
    if (!current || !chosenDate || this.busy()) return;
    const dueDate = this.convertDueDate() || undefined;
    const notes = this.convertNotes().trim() || undefined;
    this.busy.set(true);
    this.dnService.convertToInvoice(current.id, chosenDate, dueDate, notes).subscribe({
      next: res => {
        this.busy.set(false);
        this.showConvertModal.set(false);
        this.notification.success(`Converted to Sales Invoice ${res.invoiceNo}!`);
        this.load(current.id);
      },
      error: err => {
        this.busy.set(false);
        this.notification.error(err?.error?.message || 'Failed to convert delivery note to invoice');
      }
    });
  }

  voidDn(): void {
    const current = this.dn();
    if (!current || this.busy()) return;
    if (!confirm('Void this Delivery Note?')) return;
    this.busy.set(true);
    this.dnService.voidDeliveryNote(current.id).subscribe({
      next: updated => {
        this.busy.set(false);
        this.dn.set(updated);
        this.notification.success('Delivery note voided');
      },
      error: err => {
        this.busy.set(false);
        this.notification.error(err?.error?.message || 'Failed to void delivery note');
      }
    });
  }

  downloadPdf(): void {
    const current = this.dn();
    if (!current) return;
    this.dnService.getPdf(current.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `delivery-note-${current.deliveryNo}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      },
      error: () => this.notification.error('Failed to download PDF')
    });
  }
}

