import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Account } from '../../../core/models/account.model';
import {
  CostingMethod,
  Item,
  ItemCategory,
  ItemRequest,
  ItemType,
  StockMovement
} from '../../../core/models/inventory.model';
import { TaxRate } from '../../../core/models/tax-rate.model';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { AccountService } from '../../accounting/services/account.service';
import { SettingsService } from '../../settings/services/settings.service';
import { InventoryService } from '../services/inventory.service';

@Component({
  selector: 'app-item-form',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, TranslatePipe, SearchableSelectComponent],
  templateUrl: './item-form.component.html',
  styleUrls: ['./item-form.component.css']
})
export class ItemFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private inventoryService = inject(InventoryService);
  private accountService = inject(AccountService);
  private settingsService = inject(SettingsService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  itemForm!: FormGroup;
  isEditMode = signal(false);
  itemId = signal<number | null>(null);
  loading = signal(false);
  saving = signal(false);

  // Dropdown catalogs
  categories = signal<ItemCategory[]>([]);
  taxRates = signal<TaxRate[]>([]);
  incomeAccounts = signal<Account[]>([]);
  cogsAccounts = signal<Account[]>([]);
  inventoryAccounts = signal<Account[]>([]);

  // Movements ledger for edit mode
  movements = signal<StockMovement[]>([]);
  loadingMovements = signal(false);

  // Quick Add Category Modal
  showCategoryModal = signal(false);
  newCategoryName = signal('');
  newCategoryParentId = signal<number | null>(null);
  savingCategory = signal(false);

  readonly itemTypes: { value: ItemType; label: string }[] = [
    { value: 'INVENTORY', label: 'Inventory (Stocked Item)' },
    { value: 'NON_INVENTORY', label: 'Non-Inventory Consumable' },
    { value: 'SERVICE', label: 'Service / Labor' }
  ];

  readonly costingMethods: { value: CostingMethod; label: string }[] = [
    { value: 'WEIGHTED_AVERAGE', label: 'Weighted Average Costing' },
    { value: 'FIFO', label: 'First-In, First-Out (FIFO)' }
  ];

  readonly units = ['PCS', 'KG', 'BOX', 'MTR', 'LTR', 'SET', 'HR'];

  ngOnInit(): void {
    this.initForm();
    this.loadDropdowns();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const paramId = params.get('id');
      if (paramId && paramId !== 'new') {
        const id = Number(paramId);
        if (!isNaN(id)) {
          this.isEditMode.set(true);
          this.itemId.set(id);
          this.loadItem(id);
        }
      } else {
        this.isEditMode.set(false);
        this.itemId.set(null);
        this.itemForm.reset({
          sku: '',
          barcode: '',
          name: '',
      nameAr: '',
          categoryId: null,
          itemType: 'INVENTORY',
          unit: 'PCS',
          costingMethod: 'WEIGHTED_AVERAGE',
          salesPrice: 0,
          purchasePrice: 0,
          reorderLevel: 0,
          reorderQty: 0,
          incomeAccountId: null,
          cogsAccountId: null,
          inventoryAccountId: null,
          taxRateId: null,
          isActive: true
        });
        this.movements.set([]);
      }
    });
  }

  private initForm(): void {
    this.itemForm = this.fb.group({
      sku: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9-_]+$/)]],
      barcode: [''],
      name: ['', [Validators.required, Validators.minLength(2)]],
      nameAr: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
      categoryId: [null],
      itemType: ['INVENTORY' as ItemType, [Validators.required]],
      unit: ['PCS', [Validators.required]],
      costingMethod: ['WEIGHTED_AVERAGE' as CostingMethod, [Validators.required]],
      salesPrice: [0, [Validators.required, Validators.min(0)]],
      purchasePrice: [0, [Validators.required, Validators.min(0)]],
      reorderLevel: [0, [Validators.min(0)]],
      reorderQty: [0, [Validators.min(0)]],
      incomeAccountId: [null],
      cogsAccountId: [null],
      inventoryAccountId: [null],
      taxRateId: [null],
      isActive: [true]
    });
  }

  private loadDropdowns(): void {
    this.inventoryService.getCategories().subscribe({
      next: cats => this.categories.set(cats),
      error: () => {}
    });

    this.settingsService.getTaxRates().subscribe({
      next: rates => {
        this.taxRates.set(rates);
        this.applyDefaultTaxRate();
      },
      error: () => {}
    });

    this.accountService.getAccounts(0, 500).subscribe({
      next: page => {
        const accs = page.content.filter(a => !a.isGroup && a.isActive);
        this.incomeAccounts.set(accs.filter(a => a.accountType === 'INCOME'));
        this.cogsAccounts.set(accs.filter(a => a.accountType === 'EXPENSE'));
        this.inventoryAccounts.set(accs.filter(a => a.accountType === 'ASSET'));
        this.applyDefaultAccounts();
      },
      error: () => {}
    });
  }

  private applyDefaultTaxRate(): void {
    const rates = this.taxRates();
    if (!rates.length || this.itemForm.get('taxRateId')?.value != null) return;
    const defRate = rates.find((r: any) => r.isDefault && r.isActive !== false)
      || rates.find((r: any) => (r.code === 'VAT15' || r.rate === 15) && r.isActive !== false)
      || rates.find((r: any) => r.isActive !== false)
      || rates[0];
    if (defRate) {
      this.itemForm.patchValue({ taxRateId: defRate.id });
    }
  }

  private applyDefaultAccounts(): void {
    const invList = this.inventoryAccounts();
    if (invList.length && this.itemForm.get('inventoryAccountId')?.value == null) {
      const defInv = invList.find(a => a.code === '1300')
        || invList.find(a => a.name?.toLowerCase().includes('inventory'))
        || invList[0];
      if (defInv) this.itemForm.patchValue({ inventoryAccountId: defInv.id });
    }

    const cogsList = this.cogsAccounts();
    if (cogsList.length && this.itemForm.get('cogsAccountId')?.value == null) {
      const defCogs = cogsList.find(a => a.code === '5100')
        || cogsList.find(a => a.code === '5000')
        || cogsList.find(a => a.name?.toLowerCase().includes('cost of goods'))
        || cogsList[0];
      if (defCogs) this.itemForm.patchValue({ cogsAccountId: defCogs.id });
    }

    const incList = this.incomeAccounts();
    if (incList.length && this.itemForm.get('incomeAccountId')?.value == null) {
      const defInc = incList.find(a => a.code === '4100')
        || incList.find(a => a.code === '4000')
        || incList.find(a => a.name?.toLowerCase().includes('sales'))
        || incList[0];
      if (defInc) this.itemForm.patchValue({ incomeAccountId: defInc.id });
    }
  }

  loadItem(id: number): void {
    this.loading.set(true);
    this.inventoryService.getItemById(id).subscribe({
      next: item => {
        this.itemForm.patchValue({
          sku: item.sku,
          barcode: item.barcode || '',
          name: item.name,
          nameAr: item.nameAr || '',
          categoryId: item.categoryId || null,
          itemType: item.itemType,
          unit: item.unit || 'PCS',
          costingMethod: item.costingMethod || 'WEIGHTED_AVERAGE',
          salesPrice: item.salesPrice || 0,
          purchasePrice: item.purchasePrice || 0,
          reorderLevel: item.reorderLevel || 0,
          reorderQty: item.reorderQty || 0,
          incomeAccountId: item.incomeAccountId || null,
          cogsAccountId: item.cogsAccountId || null,
          inventoryAccountId: item.inventoryAccountId || null,
          taxRateId: item.taxRateId || null,
          isActive: item.isActive !== undefined ? item.isActive : true
        });
        this.applyDefaultTaxRate();
        this.applyDefaultAccounts();
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/inventory/items']);
      }
    });

    // Load Stock Movements Ledger
    this.loadingMovements.set(true);
    this.inventoryService.getItemMovements(id).subscribe({
      next: list => {
        this.movements.set(list);
        this.loadingMovements.set(false);
      },
      error: () => this.loadingMovements.set(false)
    });
  }

  onSubmit(): void {
    if (this.itemForm.invalid) {
      this.itemForm.markAllAsTouched();
      this.notificationService.warning('Please complete all required item fields.');
      return;
    }

    this.saving.set(true);
    const formVal = this.itemForm.value;
    const req: ItemRequest = {
      sku: formVal.sku.trim().toUpperCase(),
      barcode: formVal.barcode?.trim() || undefined,
      name: formVal.name.trim(),
      nameAr: formVal.nameAr.trim(),
      categoryId: formVal.categoryId ? Number(formVal.categoryId) : undefined,
      itemType: formVal.itemType,
      unit: formVal.unit,
      costingMethod: formVal.costingMethod,
      salesPrice: Number(formVal.salesPrice) || 0,
      purchasePrice: Number(formVal.purchasePrice) || 0,
      reorderLevel: Number(formVal.reorderLevel) || 0,
      reorderQty: Number(formVal.reorderQty) || 0,
      incomeAccountId: formVal.incomeAccountId ? Number(formVal.incomeAccountId) : undefined,
      cogsAccountId: formVal.cogsAccountId ? Number(formVal.cogsAccountId) : undefined,
      inventoryAccountId: formVal.inventoryAccountId ? Number(formVal.inventoryAccountId) : undefined,
      taxRateId: formVal.taxRateId ? Number(formVal.taxRateId) : undefined,
      isActive: Boolean(formVal.isActive)
    };

    if (this.isEditMode() && this.itemId()) {
      this.inventoryService.updateItem(this.itemId()!, req).subscribe({
        next: updated => {
          this.saving.set(false);
          this.notificationService.success(`Item "${updated.sku}" updated successfully.`);
          this.router.navigate(['/inventory/items']);
        },
        error: () => {
          this.saving.set(false);
        }
      });
    } else {
      this.inventoryService.createItem(req).subscribe({
        next: created => {
          this.saving.set(false);
          this.notificationService.success(`Item "${created.sku}" created successfully.`);
          this.router.navigate(['/inventory/items']);
        },
        error: () => {
          this.saving.set(false);
        }
      });
    }
  }

  openCategoryModal(): void {
    this.newCategoryName.set('');
    this.newCategoryParentId.set(null);
    this.showCategoryModal.set(true);
  }

  closeCategoryModal(): void {
    this.showCategoryModal.set(false);
  }

  saveCategory(): void {
    const name = this.newCategoryName().trim();
    if (!name) return;

    this.savingCategory.set(true);
    this.inventoryService.createCategory({
      name,
      parentId: this.newCategoryParentId() ?? undefined
    }).subscribe({
      next: created => {
        this.savingCategory.set(false);
        this.categories.update(list => [...list, created]);
        this.itemForm.patchValue({ categoryId: created.id });
        this.notificationService.success(`Category "${created.name}" created.`);
        this.closeCategoryModal();
      },
      error: () => {
        this.savingCategory.set(false);
      }
    });
  }
}
