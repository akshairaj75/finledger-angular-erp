import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { Item, ItemCategory, StockMovement, StockSummary, Warehouse } from '../../../core/models/inventory.model';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { InventoryService } from '../services/inventory.service';

@Component({
  selector: 'app-stock-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HasPermissionDirective, TranslatePipe, SearchableSelectComponent],
  templateUrl: './stock-overview.component.html',
  styleUrls: ['./stock-overview.component.css']
})
export class StockOverviewComponent implements OnInit {
  private inventoryService = inject(InventoryService);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private notificationService = inject(NotificationService);

  stockList = signal<StockSummary[]>([]);
  filteredList = signal<StockSummary[]>([]);
  inactiveList = signal<Item[]>([]);
  filteredInactiveList = signal<Item[]>([]);
  activatingId = signal<number | null>(null);
  warehouses = signal<Warehouse[]>([]);
  categories = signal<ItemCategory[]>([]);

  loading = signal(true);
  searchTerm = signal('');
  selectedWarehouseId = signal<number | null>(null);
  selectedCategoryId = signal<number | null>(null);
  selectedStatus = signal('ALL');

  // Item Movements Drawer / Modal State
  selectedItem = signal<StockSummary | null>(null);
  movements = signal<StockMovement[]>([]);
  loadingMovements = signal(false);
  movementsFromDate = signal('');
  movementsToDate = signal('');

  // KPI Metrics
  kpis = computed(() => {
    const items = this.stockList();
    return {
      totalStockValue: items.reduce((sum, item) => sum + (item.totalStockValue || 0), 0),
      activeSkus: items.length,
      lowStockCount: items.filter(i => i.status === 'LOW_STOCK').length,
      outOfStockCount: items.filter(i => i.status === 'OUT_OF_STOCK').length
    };
  });

  ngOnInit(): void {
    this.loadDependencies();
    this.loadStockSummary();
  }

  loadDependencies(): void {
    this.inventoryService.getWarehouses().subscribe({
      next: whs => this.warehouses.set(whs),
      error: () => this.notificationService.error('Failed to load warehouses')
    });

    this.inventoryService.getCategories().subscribe({
      next: cats => this.categories.set(cats),
      error: () => this.notificationService.error('Failed to load item categories')
    });
  }

  loadStockSummary(): void {
    this.loading.set(true);
    if (this.selectedStatus() === 'INACTIVE') {
      this.inventoryService
        .getItems({
          active: false,
          categoryId: this.selectedCategoryId() ?? undefined,
          size: 200
        })
        .subscribe({
          next: page => {
            this.inactiveList.set(page.content || []);
            this.applyClientFilters();
            this.loading.set(false);
          },
          error: () => {
            this.notificationService.error('Failed to load inactive items');
            this.loading.set(false);
          }
        });
      return;
    }

    this.inventoryService
      .getStockSummary(
        this.selectedCategoryId() ?? undefined,
        this.selectedWarehouseId() ?? undefined,
        this.selectedStatus()
      )
      .subscribe({
        next: data => {
          this.stockList.set(data);
          this.applyClientFilters();
          this.loading.set(false);
        },
        error: () => {
          this.notificationService.error('Failed to load stock summary');
          this.loading.set(false);
        }
      });
  }

  applyClientFilters(): void {
    const rawTerm = this.searchTerm().trim();
    const term = rawTerm.toLowerCase();

    if (this.selectedStatus() === 'INACTIVE') {
      const items = this.inactiveList();
      if (!term) {
        this.filteredInactiveList.set([...items]);
        return;
      }
      this.filteredInactiveList.set(
        items.filter(
          item =>
            item.sku.toLowerCase().includes(term) ||
            item.name.toLowerCase().includes(term) ||
            (item.categoryName && item.categoryName.toLowerCase().includes(term))
        )
      );
      return;
    }

    const list = this.stockList();
    if (!rawTerm) {
      this.filteredList.set([...list]);
      return;
    }

    this.filteredList.set(list.filter(
      item =>
        item.sku.toLowerCase().includes(term) ||
        item.name.toLowerCase().includes(term) ||
        (item.categoryName && item.categoryName.toLowerCase().includes(term))
    ));
  }

  activateItem(item: Item): void {
    if (this.activatingId() === item.id) return;
    this.activatingId.set(item.id);

    this.inventoryService
      .updateItem(item.id, {
        sku: item.sku,
        barcode: item.barcode,
        name: item.name,
        nameAr: item.nameAr,
        categoryId: item.categoryId,
        itemType: item.itemType,
        unit: item.unit,
        costingMethod: item.costingMethod,
        salesPrice: item.salesPrice,
        purchasePrice: item.purchasePrice,
        reorderLevel: item.reorderLevel,
        reorderQty: item.reorderQty,
        incomeAccountId: item.incomeAccountId,
        cogsAccountId: item.cogsAccountId,
        inventoryAccountId: item.inventoryAccountId,
        taxRateId: item.taxRateId,
        imagePath: item.imagePath,
        isActive: true
      })
      .subscribe({
        next: () => {
          this.activatingId.set(null);
          this.inactiveList.update(list => list.filter(i => i.id !== item.id));
          this.applyClientFilters();
          this.notificationService.success(`${item.sku} activated`);
        },
        error: () => {
          this.activatingId.set(null);
          this.notificationService.error(`Failed to activate ${item.sku}`);
        }
      });
  }

  onFilterChange(): void {
    this.loadStockSummary();
  }

  onStatusFilter(status: string): void {
    this.selectedStatus.set(status);
    this.loadStockSummary();
  }

  onSearch(): void {
    this.applyClientFilters();
  }

  openLedger(item: StockSummary): void {
    this.selectedItem.set(item);
    this.movements.set([]);
    this.loadingMovements.set(true);

    this.inventoryService
      .getItemMovements(
        item.itemId,
        this.selectedWarehouseId() ?? undefined,
        this.movementsFromDate() || undefined,
        this.movementsToDate() || undefined
      )
      .subscribe({
        next: movs => {
          this.movements.set(movs);
          this.loadingMovements.set(false);
        },
        error: () => {
          this.notificationService.error(`Failed to load movements for ${item.sku}`);
          this.loadingMovements.set(false);
        }
      });
  }

  closeLedger(): void {
    this.selectedItem.set(null);
    this.movements.set([]);
  }

  filterLedgerDates(): void {
    const current = this.selectedItem();
    if (current) {
      this.openLedger(current);
    }
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'IN_STOCK':
        return 'badge-success';
      case 'LOW_STOCK':
        return 'badge-warning';
      case 'OUT_OF_STOCK':
        return 'badge-danger';
      default:
        return 'badge-secondary';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'IN_STOCK':
        return 'In Stock';
      case 'LOW_STOCK':
        return 'Low Stock';
      case 'OUT_OF_STOCK':
        return 'Out of Stock';
      default:
        return status;
    }
  }

  getMovementBadgeClass(type: string): string {
    if (type.includes('PURCHASE') || type.includes('IN') || type === 'OPENING') {
      return 'badge-in';
    }
    return 'badge-out';
  }

  getWarehouseEntries(whMap: Record<string, number>): [string, number][] {
    return Object.entries(whMap || {});
  }
}

