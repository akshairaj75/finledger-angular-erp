import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Account } from '../../../core/models/account.model';
import { AccountKind, BankAccount } from '../../../core/models/bank-account.model';
import { ExpenseCategory } from '../../../core/models/expense.model';
import { ItemCategory, ItemCategoryRequest, Warehouse } from '../../../core/models/inventory.model';
import { TaxRate, TaxType } from '../../../core/models/tax-rate.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/auth/auth.service';
import { InventoryService } from '../../inventory/services/inventory.service';
import {
  AuditLogItem,
  CrmStageItem,
  CurrencyItem,
  ExchangeRateItem,
  NumberSeriesItem
} from '../models/settings.model';
import { SettingsService } from '../services/settings.service';

type SetupTab = 'banks' | 'taxes' | 'currencies' | 'categories' | 'item-categories' | 'warehouses' | 'stages' | 'series' | 'audit';

@Component({
  selector: 'app-master-setup',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, TranslatePipe, SearchableSelectComponent],
  template: `
    <div class="setup-page">
      <div class="page-header">
        <div>
          <h2>{{ 'settings.masterSetupTitle' | translate }}</h2>
          <p class="subtitle">{{ 'settings.masterSetupSubtitle' | translate }}</p>
        </div>
      </div>

      <div class="tabs-bar">
        <button [class.active]="tab() === 'banks'" (click)="tab.set('banks')">🏦 {{ 'settings.tabBanks' | translate }}</button>
        <button [class.active]="tab() === 'taxes'" (click)="tab.set('taxes')">📑 {{ 'settings.tabTaxes' | translate }}</button>
        <button [class.active]="tab() === 'currencies'" (click)="tab.set('currencies')">💱 {{ 'settings.tabCurrencies' | translate }}</button>
        <button [class.active]="tab() === 'categories'" (click)="tab.set('categories')">🧾 {{ 'settings.tabCategories' | translate }}</button>
        <button [class.active]="tab() === 'item-categories'" (click)="tab.set('item-categories')">📦 {{ 'settings.tabItemCategories' | translate }}</button>
        <button [class.active]="tab() === 'warehouses'" (click)="tab.set('warehouses')">🏭 {{ 'settings.tabWarehouses' | translate }}</button>
        <button [class.active]="tab() === 'stages'" (click)="tab.set('stages')">🎯 {{ 'settings.tabStages' | translate }}</button>
        <button [class.active]="tab() === 'series'" (click)="tab.set('series')">🔢 {{ 'settings.tabSeries' | translate }}</button>
        <button [class.active]="tab() === 'audit'" (click)="tab.set('audit'); loadAuditLogs()">📜 {{ 'settings.tabAudit' | translate }}</button>
      </div>

      <!-- TAB 1: BANK ACCOUNTS -->
      <div class="tab-panel" *ngIf="tab() === 'banks'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.activeBankAccounts' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'common.name' | translate }}</th><th>{{ 'settings.bankName' | translate }}</th><th>{{ 'common.currency' | translate }}</th><th>{{ 'common.type' | translate }}</th><th>{{ 'common.account' | translate }}</th><th class="text-right">{{ 'common.action' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let b of bankAccounts()" [class.row-just-saved]="recentlySavedKey() === 'bank-' + b.id">
                  <td class="font-medium">{{ b.name }}</td>
                  <td>{{ b.bankName || '-' }}</td>
                  <td>{{ b.currencyCode }}</td>
                  <td>{{ b.accountKind }}</td>
                  <td>{{ getAccountLabel(b.glAccountId) }}</td>
                  <td class="text-right">
                    <button type="button" class="btn-sm btn-ghost" (click)="editBank(b)">{{ 'common.edit' | translate }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingBankId() ? ('settings.editBankAccount' | translate) : ('settings.addBankAccount' | translate) }}</h3>
            <form [formGroup]="bankForm" (ngSubmit)="saveBank()" class="stack-form">
              <label>{{ 'settings.accountName' | translate }} * <input type="text" formControlName="name" [placeholder]="'settings.accountNamePlaceholder' | translate" /></label>
              <label>{{ 'settings.bankName' | translate }} <input type="text" formControlName="bankName" [placeholder]="'settings.bankNamePlaceholder' | translate" /></label>
              <label>{{ 'purchases.bankIban' | translate }} <input type="text" formControlName="iban" placeholder="SA..." /></label>
              <label>{{ 'common.currency' | translate }} * <input type="text" formControlName="currencyCode" maxlength="3" /></label>
              <label>{{ 'settings.accountKind' | translate }} *
                <select formControlName="accountKind">
                  <option value="BANK">BANK</option>
                  <option value="CASH">CASH</option>
                  <option value="CARD">CARD</option>
                </select>
              </label>
              <label>{{ 'settings.linkedGlAccount' | translate }} *
                <app-searchable-select
                  formControlName="glAccountId"
                  [options]="assetAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  placeholder="Select GL account..."
                  searchPlaceholder="Search code or account..."
                  [clearable]="false"
                />
              </label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="bankForm.invalid || savingMaster() || (editingBankId() !== null && bankForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingBankId() ? ('settings.updateBankAccount' | translate) : ('settings.addBankAccount' | translate)) }}
                </button>
                <button type="button" class="btn-sm btn-ghost" *ngIf="editingBankId()" [disabled]="savingMaster()" (click)="cancelBankEdit()">{{ 'common.cancel' | translate }}</button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'banks' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 2: TAX RATES -->
      <div class="tab-panel" *ngIf="tab() === 'taxes'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.configuredTaxRates' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'common.code' | translate }}</th><th>{{ 'common.name' | translate }}</th><th>{{ 'common.type' | translate }}</th><th>{{ 'settings.rate' | translate }} (%)</th><th class="text-right">{{ 'common.action' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let t of taxRates()" [class.row-just-saved]="recentlySavedKey() === 'tax-' + t.id">
                  <td class="font-medium">{{ t.code }}</td>
                  <td>{{ t.name }}</td>
                  <td>{{ t.taxType }}</td>
                  <td>{{ t.rate }}%</td>
                  <td class="text-right">
                    <button type="button" class="btn-sm btn-ghost" (click)="editTax(t)">{{ 'common.edit' | translate }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingTaxId() ? ('settings.editTaxRate' | translate) : ('settings.addTaxRate' | translate) }}</h3>
            <form [formGroup]="taxForm" (ngSubmit)="saveTax()" class="stack-form">
              <label>{{ 'settings.taxCode' | translate }} * <input type="text" formControlName="code" placeholder="VAT15-NEW" /></label>
              <label>{{ 'common.name' | translate }} * <input type="text" formControlName="name" placeholder="Standard 15%" /></label>
              <label>{{ 'common.type' | translate }} *
                <select formControlName="taxType">
                  <option value="STANDARD">STANDARD</option>
                  <option value="ZERO">ZERO</option>
                  <option value="EXEMPT">EXEMPT</option>
                  <option value="OUT_OF_SCOPE">OUT_OF_SCOPE</option>
                </select>
              </label>
              <label>{{ 'settings.rate' | translate }} % * <input type="number" step="0.01" formControlName="rate" /></label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="taxForm.invalid || savingMaster() || (editingTaxId() !== null && taxForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingTaxId() ? ('settings.updateTaxRate' | translate) : ('settings.saveTaxRate' | translate)) }}
                </button>
                <button type="button" class="btn-sm btn-ghost" *ngIf="editingTaxId()" [disabled]="savingMaster()" (click)="cancelTaxEdit()">{{ 'common.cancel' | translate }}</button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'taxes' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 3: CURRENCIES & FX -->
      <div class="tab-panel" *ngIf="tab() === 'currencies'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.exchangeRates' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'common.currency' | translate }}</th><th>{{ 'common.date' | translate }}</th><th>{{ 'settings.rate' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let fx of exchangeRates()">
                  <td class="font-medium">{{ fx.fromCurrency }} → {{ fx.toCurrency }}</td>
                  <td>{{ fx.rateDate }}</td>
                  <td>{{ fx.rate }}</td>
                </tr>
                <tr *ngIf="!exchangeRates().length"><td colspan="3" class="text-muted">{{ 'settings.noCustomRates' | translate }}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ 'settings.recordExchangeRate' | translate }}</h3>
            <form [formGroup]="fxForm" (ngSubmit)="saveFx()" class="stack-form">
              <label>{{ 'settings.fromCurrency' | translate }} *
                <app-searchable-select
                  formControlName="fromCurrency"
                  [options]="currencies()"
                  valueKey="code"
                  labelKey="name"
                  subLabelKey="code"
                  placeholder="Select currency..."
                  searchPlaceholder="Search currency..."
                  [clearable]="false"
                />
              </label>
              <label>{{ 'settings.toCurrency' | translate }} *
                <app-searchable-select
                  formControlName="toCurrency"
                  [options]="currencies()"
                  valueKey="code"
                  labelKey="name"
                  subLabelKey="code"
                  placeholder="Select currency..."
                  searchPlaceholder="Search currency..."
                  [clearable]="false"
                />
              </label>
              <label>{{ 'settings.effectiveDate' | translate }} * <input type="date" formControlName="rateDate" /></label>
              <label>{{ 'settings.rate' | translate }} * <input type="number" step="0.0001" formControlName="rate" /></label>
              <button type="submit" class="btn-primary" [disabled]="fxForm.invalid">{{ 'settings.setRate' | translate }}</button>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 4: EXPENSE CATEGORIES -->
      <div class="tab-panel" *ngIf="tab() === 'categories'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.expensePolicyCategories' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'common.name' | translate }}</th><th>{{ 'common.account' | translate }}</th><th>{{ 'expenses.policyLimit' | translate }}</th><th>{{ 'expenses.receipt' | translate }}</th><th class="text-right">{{ 'common.action' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let c of categories()" [class.row-just-saved]="recentlySavedKey() === 'cat-' + c.id">
                  <td class="font-medium">{{ c.name }}</td>
                  <td>{{ getAccountLabel(c.accountId) }}</td>
                  <td>{{ c.limitPerClaim ? (c.limitPerClaim | number:'1.2-2') : ('expenses.noLimit' | translate) }}</td>
                  <td>{{ c.receiptRequired ? ('common.yes' | translate) : ('common.optional' | translate) }}</td>
                  <td class="text-right">
                    <button type="button" class="btn-sm btn-ghost" (click)="editCategory(c)">{{ 'common.edit' | translate }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingCategoryId() ? ('settings.editExpenseCategory' | translate) : ('settings.addExpenseCategory' | translate) }}</h3>
            <form [formGroup]="catForm" (ngSubmit)="saveCategory()" class="stack-form">
              <label>{{ 'settings.categoryName' | translate }} * <input type="text" formControlName="name" [placeholder]="'settings.categoryNamePlaceholder' | translate" /></label>
              <label>{{ 'settings.expenseGlAccount' | translate }} *
                <app-searchable-select
                  formControlName="accountId"
                  [options]="expenseAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  placeholder="Select expense GL account..."
                  searchPlaceholder="Search code or account..."
                  [clearable]="false"
                />
              </label>
              <label>{{ 'settings.perClaimLimit' | translate }} ({{ 'common.optional' | translate }}) <input type="number" formControlName="limitPerClaim" /></label>
              <label class="inline-check"><input type="checkbox" formControlName="receiptRequired" /> {{ 'settings.requireReceiptUpload' | translate }}</label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="catForm.invalid || savingMaster() || (editingCategoryId() !== null && catForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingCategoryId() ? ('settings.updateExpenseCategory' | translate) : ('settings.addCategory' | translate)) }}
                </button>
                <button type="button" class="btn-sm btn-ghost" *ngIf="editingCategoryId()" [disabled]="savingMaster()" (click)="cancelCategoryEdit()">{{ 'common.cancel' | translate }}</button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'categories' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 4B: ITEM CATEGORIES -->
      <div class="tab-panel" *ngIf="tab() === 'item-categories'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.stockItemCategories' | translate }}</h3>
            <table class="data-table">
              <thead>
                <tr>
                  <th>{{ 'common.name' | translate }}</th>
                  <th>{{ 'settings.parent' | translate }}</th>
                  <th>{{ 'settings.incomeGl' | translate }}</th>
                  <th>{{ 'settings.inventoryGl' | translate }}</th>
                  <th>{{ 'settings.cogsGl' | translate }}</th>
                  <th class="text-right">{{ 'common.action' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let ic of itemCategories()" [class.row-just-saved]="recentlySavedKey() === 'item-cat-' + ic.id">
                  <td class="font-medium">{{ ic.name }}</td>
                  <td>{{ ic.parentName || '-' }}</td>
                  <td>{{ getAccountLabel(ic.incomeAccountId) }}</td>
                  <td>{{ getAccountLabel(ic.inventoryAccountId) }}</td>
                  <td>{{ getAccountLabel(ic.cogsAccountId) }}</td>
                  <td class="text-right actions-cell">
                    <button type="button" class="btn-sm btn-ghost" (click)="editItemCategory(ic)">{{ 'common.edit' | translate }}</button>
                    <button type="button" class="btn-sm btn-danger-sm" (click)="deleteItemCategory(ic)">{{ 'common.delete' | translate }}</button>
                  </td>
                </tr>
                <tr *ngIf="itemCategories().length === 0">
                  <td colspan="6" class="text-muted">{{ 'settings.noItemCategories' | translate }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingItemCategoryId() ? ('settings.editItemCategory' | translate) : ('settings.addItemCategory' | translate) }}</h3>
            <form [formGroup]="itemCatForm" (ngSubmit)="saveItemCategory()" class="stack-form">
              <label>{{ 'settings.categoryName' | translate }} * <input type="text" formControlName="name" placeholder="e.g. Air Purifiers" /></label>
              <label>{{ 'settings.parentCategory' | translate }} ({{ 'common.optional' | translate }})
                <app-searchable-select
                  formControlName="parentId"
                  [options]="availableParentItemCategories()"
                  valueKey="id"
                  labelKey="name"
                  placeholder="None (Top-level category)"
                  searchPlaceholder="Search parent category..."
                  [clearable]="true"
                />
              </label>
              <label>{{ 'settings.defaultIncomeAccount' | translate }} ({{ 'common.optional' | translate }})
                <app-searchable-select
                  formControlName="incomeAccountId"
                  [options]="incomeAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  placeholder="Select income GL account..."
                  searchPlaceholder="Search code or account..."
                  [clearable]="true"
                />
              </label>
              <label>{{ 'settings.defaultInventoryAccount' | translate }} ({{ 'common.optional' | translate }})
                <app-searchable-select
                  formControlName="inventoryAccountId"
                  [options]="assetAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  placeholder="Select inventory GL account..."
                  searchPlaceholder="Search code or account..."
                  [clearable]="true"
                />
              </label>
              <label>{{ 'settings.defaultCogsAccount' | translate }} ({{ 'common.optional' | translate }})
                <app-searchable-select
                  formControlName="cogsAccountId"
                  [options]="expenseAccounts()"
                  valueKey="id"
                  labelKey="name"
                  subLabelKey="code"
                  [searchKeys]="['accountType']"
                  placeholder="Select COGS GL account..."
                  searchPlaceholder="Search code or account..."
                  [clearable]="true"
                />
              </label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="itemCatForm.invalid || savingMaster() || (editingItemCategoryId() !== null && itemCatForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingItemCategoryId() ? ('settings.updateItemCategory' | translate) : ('settings.addCategory' | translate)) }}
                </button>
                <button *ngIf="editingItemCategoryId()" type="button" class="btn-sm btn-ghost" [disabled]="savingMaster()" (click)="cancelItemCategoryEdit()">
                  {{ 'common.cancel' | translate }}
                </button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'item-categories' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 5: WAREHOUSES -->
      <div class="tab-panel" *ngIf="tab() === 'warehouses'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.configuredWarehouses' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'common.code' | translate }}</th><th>{{ 'common.name' | translate }}</th><th>{{ 'common.address' | translate }}</th><th>{{ 'common.status' | translate }}</th><th class="text-right">{{ 'common.action' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let w of warehouses()" [class.row-just-saved]="recentlySavedKey() === 'wh-' + w.id">
                  <td class="font-medium">{{ w.code }}</td>
                  <td>{{ w.name }}</td>
                  <td>{{ w.address || '-' }}</td>
                  <td>{{ w.isDefault ? ('⭐ ' + ('settings.defaultTag' | translate)) : ('common.no' | translate) }}</td>
                  <td class="text-right">
                    <button type="button" class="btn-sm btn-ghost" (click)="editWarehouse(w)">{{ 'common.edit' | translate }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingWarehouseId() ? ('settings.editWarehouse' | translate) : ('settings.addWarehouse' | translate) }}</h3>
            <form [formGroup]="whForm" (ngSubmit)="saveWarehouse()" class="stack-form">
              <label>{{ 'settings.warehouseCode' | translate }} * <input type="text" formControlName="code" placeholder="WH-RUH" /></label>
              <label>{{ 'settings.warehouseName' | translate }} * <input type="text" formControlName="name" placeholder="Riyadh Distribution Center" /></label>
              <label>{{ 'common.address' | translate }} <input type="text" formControlName="address" /></label>
              <label class="inline-check"><input type="checkbox" formControlName="isDefault" /> {{ 'settings.markAsDefaultWarehouse' | translate }}</label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="whForm.invalid || savingMaster() || (editingWarehouseId() !== null && whForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingWarehouseId() ? ('settings.updateWarehouse' | translate) : ('settings.createWarehouse' | translate)) }}
                </button>
                <button type="button" class="btn-sm btn-ghost" *ngIf="editingWarehouseId()" [disabled]="savingMaster()" (click)="cancelWarehouseEdit()">{{ 'common.cancel' | translate }}</button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'warehouses' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 6: CRM PIPELINE STAGES (Section 4.16) -->
      <div class="tab-panel" *ngIf="tab() === 'stages'">
        <div class="panel-grid">
          <div class="card">
            <h3>{{ 'settings.salesPipelineStages' | translate }}</h3>
            <table class="data-table">
              <thead><tr><th>{{ 'settings.order' | translate }}</th><th>{{ 'settings.stageName' | translate }}</th><th>{{ 'crm.winProbability' | translate }}</th><th>{{ 'settings.stageType' | translate }}</th><th class="text-right">{{ 'common.action' | translate }}</th></tr></thead>
              <tbody>
                <tr *ngFor="let s of crmStages()" [class.row-just-saved]="recentlySavedKey() === 'stage-' + s.id">
                  <td>{{ s.sortOrder }}</td>
                  <td class="font-medium">{{ s.name }}</td>
                  <td>{{ s.probabilityPct }}%</td>
                  <td><span class="pill" [ngClass]="'pill-' + s.stageType">{{ s.stageType }}</span></td>
                  <td class="text-right">
                    <button type="button" class="btn-sm btn-ghost" (click)="editStage(s)">{{ 'common.edit' | translate }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="card form-card">
            <h3>{{ editingStageId() ? ('settings.editPipelineStage' | translate) : ('settings.addPipelineStage' | translate) }}</h3>
            <form [formGroup]="stageForm" (ngSubmit)="saveStage()" class="stack-form">
              <label>{{ 'settings.stageName' | translate }} * <input type="text" formControlName="name" placeholder="Technical Review" /></label>
              <label>{{ 'settings.sortOrder' | translate }} * <input type="number" formControlName="sortOrder" min="1" /></label>
              <label>{{ 'crm.winProbability' | translate }} (%) * <input type="number" formControlName="probabilityPct" min="0" max="100" /></label>
              <label>{{ 'settings.stageType' | translate }} *
                <select formControlName="stageType">
                  <option value="OPEN">OPEN</option>
                  <option value="WON">WON</option>
                  <option value="LOST">LOST</option>
                </select>
              </label>
              <div class="form-actions">
                <button type="submit" class="btn-primary" [disabled]="stageForm.invalid || savingMaster() || (editingStageId() !== null && stageForm.pristine)">
                  {{ savingMaster() ? ('common.saving' | translate) : (editingStageId() ? ('settings.updatePipelineStage' | translate) : ('settings.createStage' | translate)) }}
                </button>
                <button type="button" class="btn-sm btn-ghost" *ngIf="editingStageId()" [disabled]="savingMaster()" (click)="cancelStageEdit()">{{ 'common.cancel' | translate }}</button>
              </div>
              <div class="inline-save-banner" *ngIf="tab() === 'stages' && inlineSaveSuccess() as msg">✓ {{ msg }}</div>
            </form>
          </div>
        </div>
      </div>

      <!-- TAB 7: NUMBER SERIES (Section 4.16) -->
      <div class="tab-panel" *ngIf="tab() === 'series'">
        <div class="card">
          <h3>{{ 'settings.docNumberSeries' | translate }}</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>{{ 'common.type' | translate }}</th>
                <th>{{ 'settings.prefix' | translate }}</th>
                <th>{{ 'settings.nextSequence' | translate }}</th>
                <th>{{ 'settings.zeroPadding' | translate }}</th>
                <th class="text-right">{{ 'common.action' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let ns of numberSeries()" [class.row-just-saved]="recentlySavedKey() === 'series-' + ns.id">
                <td class="font-medium">{{ ns.docType }}</td>
                <td><input type="text" [ngModel]="ns.prefix" (ngModelChange)="ns.prefix = $event" class="inline-input" /></td>
                <td><input type="number" [ngModel]="ns.nextNumber" (ngModelChange)="ns.nextNumber = $event" min="1" class="inline-input short" /></td>
                <td><input type="number" [ngModel]="ns.padding" (ngModelChange)="ns.padding = $event" min="1" max="8" class="inline-input short" /></td>
                <td class="text-right">
                  <button type="button" class="btn-sm" [disabled]="savingMaster() || !isSeriesDirty(ns)" (click)="saveSeries(ns)">{{ 'common.save' | translate }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- TAB 8: AUDIT LOGS (Section 4.16 / 6.2) -->
      <div class="tab-panel" *ngIf="tab() === 'audit'">
        <div class="card">
          <div class="audit-toolbar">
            <div>
              <h3>{{ 'settings.systemAuditTrail' | translate }}</h3>
              <p class="audit-subtitle" *ngIf="auditTotalElements() > 0">{{ auditTotalElements() }} {{ 'settings.entriesRecorded' | translate }}</p>
            </div>
            <div class="audit-filters">
              <input
                type="text"
                [ngModel]="auditEntityFilter()"
                (ngModelChange)="auditEntityFilter.set($event)"
                (keyup.enter)="loadAuditLogs(0)"
                [placeholder]="'settings.filterByEntity' | translate"
                class="inline-input"
              />
              <select [ngModel]="auditActionFilter()" (ngModelChange)="auditActionFilter.set($event); loadAuditLogs(0)" class="inline-input">
                <option value="">{{ 'settings.allActions' | translate }}</option>
                <option value="FAILED">FAILED</option>
                <option value="CREATE">CREATE</option>
                <option value="UPDATE">UPDATE</option>
                <option value="POST">POST</option>
                <option value="APPROVE">APPROVE</option>
                <option value="CONVERT">CONVERT</option>
                <option value="VOID">VOID</option>
                <option value="REJECT">REJECT</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input type="date" [ngModel]="auditFrom()" (ngModelChange)="auditFrom.set($event)" class="inline-input" />
              <input type="date" [ngModel]="auditTo()" (ngModelChange)="auditTo.set($event)" class="inline-input" />
              <button type="button" class="btn-sm" (click)="loadAuditLogs(0)">{{ 'common.filter' | translate }}</button>
              <button type="button" class="btn-sm btn-ghost" (click)="resetAuditFilters()">{{ 'common.reset' | translate }}</button>
            </div>
          </div>

          <div *ngIf="auditLoading()" class="audit-loading">{{ 'settings.loadingAuditLogs' | translate }}</div>

          <table class="data-table audit-table" *ngIf="!auditLoading()">
            <thead>
              <tr>
                <th>{{ 'settings.timestamp' | translate }}</th>
                <th>{{ 'common.user' | translate }}</th>
                <th>{{ 'common.action' | translate }}</th>
                <th>{{ 'settings.entity' | translate }}</th>
                <th>{{ 'settings.recordId' | translate }}</th>
                <th>{{ 'settings.changeDetails' | translate }}</th>
                <th class="text-right">{{ 'settings.inspect' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let log of auditLogs()" class="audit-row" [class.audit-row-failed]="log.action === 'FAILED'" (click)="openAuditDetail(log)">
                <td class="audit-time">{{ log.createdAt | date:'dd MMM y, HH:mm:ss' }}</td>
                <td class="font-medium">{{ log.userName || 'System' }}</td>
                <td><span class="pill" [ngClass]="getAuditActionClass(log.action)">{{ log.action }}</span></td>
                <td><span class="entity-chip">{{ log.entityName }}</span></td>
                <td class="mono-id">{{ getAuditRecordRef(log) }}</td>
                <td class="audit-summary">{{ getAuditSummary(log) }}</td>
                <td class="text-right" (click)="$event.stopPropagation()">
                  <button type="button" class="btn-sm btn-ghost" (click)="openAuditDetail(log)">{{ 'common.view' | translate }}</button>
                </td>
              </tr>
              <tr *ngIf="!auditLogs().length">
                <td colspan="7" class="text-muted">{{ 'settings.noAuditEntries' | translate }}</td>
              </tr>
            </tbody>
          </table>

          <div class="audit-pagination" *ngIf="auditTotalPages() > 1">
            <span class="audit-page-info">{{ auditPage() + 1 }} / {{ auditTotalPages() }}</span>
            <div class="audit-page-actions">
              <button type="button" class="btn-sm btn-ghost" [disabled]="auditPage() === 0" (click)="loadAuditLogs(auditPage() - 1)">{{ 'common.previous' | translate }}</button>
              <button type="button" class="btn-sm btn-ghost" [disabled]="auditPage() + 1 >= auditTotalPages()" (click)="loadAuditLogs(auditPage() + 1)">{{ 'common.next' | translate }}</button>
            </div>
          </div>
        </div>

        <!-- Audit Detail Modal -->
        <div class="audit-modal-backdrop" *ngIf="selectedAuditLog() as sel" (click)="closeAuditDetail()">
          <div class="audit-modal" (click)="$event.stopPropagation()">
            <div class="audit-modal-header">
              <div>
                <h4>
                  <span class="pill" [ngClass]="getAuditActionClass(sel.action)">{{ sel.action }}</span>
                  {{ sel.entityName }} <span class="mono-id">{{ getAuditRecordRef(sel) }}</span>
                </h4>
                <p class="audit-modal-meta">
                  {{ sel.createdAt | date:'medium' }} &bull; {{ sel.userName || 'System' }}
                  <span *ngIf="sel.ipAddress"> &bull; IP: {{ sel.ipAddress }}</span>
                </p>
              </div>
              <button type="button" class="audit-modal-close" (click)="closeAuditDetail()">&times;</button>
            </div>

            <div class="audit-modal-body">
              <div class="failed-banner" *ngIf="sel.action === 'FAILED' && getFailedAuditDetail(sel) as fail">
                <div class="failed-banner-title">
                  Action Blocked &bull; HTTP {{ fail.status }} &bull; {{ fail.errorCode }}
                </div>
                <div class="failed-banner-reason">{{ fail.reason }}</div>
                <div class="failed-banner-endpoint">{{ fail.method }} {{ fail.endpoint }}</div>
              </div>

              <div class="diff-toolbar" *ngIf="sel.action !== 'FAILED' && auditDiffRows().length && hasChangedAuditRows()">
                <label class="diff-toggle">
                  <input type="checkbox" [checked]="!showAllAuditFields()" (change)="showAllAuditFields.set(!$any($event.target).checked)" />
                  <span>{{ 'settings.showChangedFieldsOnly' | translate }} ({{ changedAuditRowCount() }} / {{ auditDiffRows().length }})</span>
                </label>
              </div>

              <table class="diff-table" *ngIf="sel.action !== 'FAILED' && visibleAuditDiffRows().length">
                <thead>
                  <tr>
                    <th>{{ 'settings.diffField' | translate }}</th>
                    <th>{{ 'settings.previousValue' | translate }}</th>
                    <th>{{ 'settings.newValue' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let row of visibleAuditDiffRows()" [class.diff-changed]="row.changed" [class.diff-unchanged]="!row.changed">
                    <td class="diff-field">{{ formatAuditFieldLabel(row.field) }}</td>
                    <td class="diff-val" [class.diff-old]="row.changed">{{ row.oldVal }}</td>
                    <td class="diff-val" [class.diff-new]="row.changed">{{ row.newVal }}</td>
                  </tr>
                </tbody>
              </table>
              <p *ngIf="sel.action !== 'FAILED' && !visibleAuditDiffRows().length" class="text-muted">{{ 'settings.noStructuredChanges' | translate }}</p>

              <details class="raw-json-details" *ngIf="sel.oldValues || sel.newValues">
                <summary>{{ 'settings.rawJsonPayload' | translate }}</summary>
                <div class="raw-json-grid">
                  <div *ngIf="sel.oldValues">
                    <div class="raw-json-label">{{ 'settings.oldValues' | translate }}</div>
                    <pre class="raw-json-pre">{{ formatPrettyJson(sel.oldValues) }}</pre>
                  </div>
                  <div *ngIf="sel.newValues">
                    <div class="raw-json-label">{{ 'settings.newValues' | translate }}</div>
                    <pre class="raw-json-pre">{{ formatPrettyJson(sel.newValues) }}</pre>
                  </div>
                </div>
              </details>
            </div>

            <div class="audit-modal-footer">
              <button type="button" class="btn-sm btn-ghost" (click)="closeAuditDetail()">{{ 'common.close' | translate }}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .setup-page { padding: 1.5rem; width: 100%; }
    .page-header { margin-bottom: 1.25rem; }
    .page-header h2 { margin: 0; font-size: 1.45rem; color: #0f172a; }
    .subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.875rem; }
    .tabs-bar { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; }
    .tabs-bar button {
      background: #fff;
      border: 1px solid #cbd5e1;
      padding: 0.5rem 0.9rem;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.82rem;
      color: #475569;
      cursor: pointer;
    }
    .tabs-bar button.active { background: #2563eb; color: #fff; border-color: #2563eb; }
    .panel-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: 1.25rem; align-items: start; }
    .panel-grid > * { min-width: 0; }
    @media (max-width: 1180px) { .panel-grid { grid-template-columns: minmax(0, 1fr); } }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1.25rem; overflow-x: auto; width: 100%; max-width: 100%; -webkit-overflow-scrolling: touch; }
    .card h3 { margin: 0 0 1rem; font-size: 1.05rem; color: #0f172a; }
    .data-table { width: 100%; min-width: 460px; border-collapse: collapse; }
    .data-table th { text-align: start; padding: 0.6rem; font-size: 0.75rem; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    .data-table td { padding: 0.65rem 0.6rem; font-size: 0.86rem; border-bottom: 1px solid #f1f5f9; }
    .font-medium { font-weight: 600; }
    .text-right { text-align: end; }
    .text-muted { color: #94a3b8; text-align: center; }
    .stack-form { display: flex; flex-direction: column; gap: 0.85rem; }
    .stack-form label { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.8rem; font-weight: 600; color: #334155; }
    .stack-form input, .stack-form select { padding: 0.5rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 8px; }
    .stack-form label.inline-check { flex-direction: row; align-items: center; gap: 0.5rem; }
    .btn-primary { background: #2563eb; color: #fff; border: none; padding: 0.6rem 1rem; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .btn-sm { background: #2563eb; color: #fff; border: none; padding: 0.35rem 0.85rem; border-radius: 6px; font-weight: 600; cursor: pointer; font-size: 0.8rem; }
    .btn-primary:disabled, .btn-sm:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-danger-sm { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
    .btn-danger-sm:hover { background: #fecaca; }
    .actions-cell { white-space: nowrap; display: flex; justify-content: flex-end; gap: 0.4rem; }
    .form-actions { display: flex; gap: 0.5rem; align-items: center; }
    .inline-input { padding: 0.35rem 0.6rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.84rem; }
    .inline-input.short { width: 85px; }
    .pill { padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .pill-OPEN { background: #eff6ff; color: #1d4ed8; }
    .pill-WON { background: #dcfce7; color: #166534; }
    .pill-LOST { background: #fee2e2; color: #991b1b; }
    .audit-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; }
    .audit-toolbar h3 { margin: 0; }
    .audit-subtitle { margin: 0.15rem 0 0; font-size: 0.78rem; color: #64748b; }
    .audit-filters { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .btn-ghost { background: #f8fafc; color: #334155; border: 1px solid #cbd5e1; }
    .btn-ghost:hover:not(:disabled) { background: #e2e8f0; }
    .btn-ghost:disabled { opacity: 0.5; cursor: not-allowed; }
    .audit-loading { padding: 1.5rem; text-align: center; color: #64748b; font-size: 0.88rem; }
    .audit-row { cursor: pointer; transition: background 0.12s ease; }
    .audit-row:hover { background: #f8fafc; }
    .audit-time { white-space: nowrap; color: #475569; font-size: 0.8rem; }
    .entity-chip { background: #f1f5f9; color: #334155; padding: 0.15rem 0.5rem; border-radius: 6px; font-size: 0.76rem; font-weight: 600; }
    .mono-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; color: #475569; }
    .audit-summary { max-width: 360px; color: #334155; font-size: 0.8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pill-create { background: #dcfce7; color: #166534; }
    .pill-update { background: #dbeafe; color: #1d4ed8; }
    .pill-delete { background: #fee2e2; color: #991b1b; }
    .pill-post { background: #ede9fe; color: #6d28d9; }
    .pill-void { background: #fef3c7; color: #92400e; }
    .pill-failed { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; }
    .audit-row-failed { background: #fff5f5; }
    .audit-row-failed:hover { background: #fee2e2; }
    .pill-approve { background: #d1fae5; color: #065f46; }
    .pill-reject { background: #ffedd5; color: #c2410c; }
    .pill-convert { background: #cffafe; color: #0e7490; }
    .pill-neutral { background: #f1f5f9; color: #475569; }
    .audit-pagination { display: flex; justify-content: space-between; align-items: center; margin-top: 1rem; padding-top: 0.75rem; border-top: 1px solid #e2e8f0; }
    .audit-page-info { font-size: 0.8rem; color: #64748b; }
    .audit-page-actions { display: flex; gap: 0.5rem; }
    .audit-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: flex; align-items: center; justify-content: center; z-index: 1100; padding: 1rem; }
    .audit-modal { background: #fff; border-radius: 12px; width: 100%; max-width: min(780px, calc(100vw - 2rem)); max-height: 85vh; display: flex; flex-direction: column; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); overflow: hidden; }
    .audit-modal-header { display: flex; justify-content: space-between; align-items: flex-start; padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0; flex-shrink: 0; }
    .audit-modal-header h4 { margin: 0; display: flex; align-items: center; gap: 0.5rem; font-size: 1.05rem; color: #0f172a; }
    .audit-modal-meta { margin: 0.35rem 0 0; font-size: 0.8rem; color: #64748b; }
    .audit-modal-close { background: none; border: none; font-size: 1.5rem; line-height: 1; color: #64748b; cursor: pointer; }
    .audit-modal-body { padding: 1rem 1.25rem; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
    .diff-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    .diff-table th { text-align: start; padding: 0.5rem 0.6rem; background: #f8fafc; color: #475569; font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.03em; border-bottom: 1px solid #e2e8f0; }
    .diff-table td { padding: 0.5rem 0.6rem; border-bottom: 1px solid #f1f5f9; vertical-align: top; word-break: break-word; }
    .diff-changed { background: #fffbeb; }
    .diff-field { font-weight: 600; color: #1e293b; width: 24%; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; }
    .diff-val { width: 38%; }
    .diff-old { color: #991b1b; font-weight: 500; }
    .diff-new { color: #166534; font-weight: 500; }
    .diff-unchanged td { color: #64748b; }
    .diff-toolbar { display: flex; justify-content: flex-end; margin-bottom: 0.6rem; }
    .diff-toggle { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.78rem; color: #475569; cursor: pointer; user-select: none; }
    .failed-banner { background: #fef2f2; border: 1px solid #fecaca; border-left: 4px solid #dc2626; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 0.75rem; }
    .failed-banner-title { font-size: 0.76rem; font-weight: 700; color: #991b1b; text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 0.3rem; }
    .failed-banner-reason { font-size: 0.92rem; font-weight: 600; color: #7f1d1d; margin-bottom: 0.35rem; }
    .failed-banner-endpoint { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.76rem; color: #b91c1c; }
    .row-just-saved { background: #ecfdf5 !important; transition: background-color 0.6s ease; }
    .inline-save-banner { margin-top: 0.65rem; padding: 0.45rem 0.7rem; border-radius: 6px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.8rem; font-weight: 600; }
    .raw-json-details { margin-top: 1rem; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.6rem 0.85rem; background: #f8fafc; }
    .raw-json-details summary { cursor: pointer; font-size: 0.8rem; font-weight: 600; color: #475569; }
    .raw-json-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem; margin-top: 0.6rem; }
    .raw-json-label { font-size: 0.72rem; font-weight: 700; color: #64748b; margin-bottom: 0.25rem; text-transform: uppercase; }
    .raw-json-pre { margin: 0; padding: 0.65rem; background: #0f172a; color: #e2e8f0; border-radius: 6px; font-size: 0.72rem; max-height: 220px; overflow: auto; white-space: pre-wrap; }
    .audit-modal-footer { display: flex; justify-content: flex-end; padding: 0.75rem 1.25rem; border-top: 1px solid #e2e8f0; }

    @media (max-width: 767px) {
      .setup-page { padding: 0.75rem; }
      .page-header { flex-direction: column; align-items: flex-start; }
      .tabs-bar { gap: 0.35rem; }
      .tabs-bar button { padding: 0.4rem 0.65rem; font-size: 0.78rem; flex: 1 1 auto; text-align: center; }
      .panel-grid { grid-template-columns: 1fr; }
      .card { padding: 0.85rem; }
    }
  `]
})
export class MasterSetupComponent implements OnInit {
  private settingsService = inject(SettingsService);
  private authService = inject(AuthService);
  baseCurrency = this.authService.baseCurrency;
  private inventoryService = inject(InventoryService);
  private notification = inject(NotificationService);
  private fb = inject(FormBuilder);

  tab = signal<SetupTab>('banks');
  accounts = signal<Account[]>([]);
  bankAccounts = signal<BankAccount[]>([]);
  editingBankId = signal<number | null>(null);
  taxRates = signal<TaxRate[]>([]);
  editingTaxId = signal<number | null>(null);
  currencies = signal<CurrencyItem[]>([]);
  exchangeRates = signal<ExchangeRateItem[]>([]);
  categories = signal<ExpenseCategory[]>([]);
  editingCategoryId = signal<number | null>(null);
  itemCategories = signal<ItemCategory[]>([]);
  editingItemCategoryId = signal<number | null>(null);
  warehouses = signal<Warehouse[]>([]);
  editingWarehouseId = signal<number | null>(null);
  crmStages = signal<CrmStageItem[]>([]);
  editingStageId = signal<number | null>(null);
  savingMaster = signal<boolean>(false);
  recentlySavedKey = signal<string | null>(null);
  inlineSaveSuccess = signal<string | null>(null);
  private originalSeriesSnapshot = new Map<number, string>();
  numberSeries = signal<NumberSeriesItem[]>([]);
  auditLogs = signal<AuditLogItem[]>([]);
  auditLoading = signal<boolean>(false);
  auditPage = signal<number>(0);
  auditTotalPages = signal<number>(0);
  auditTotalElements = signal<number>(0);
  selectedAuditLog = signal<AuditLogItem | null>(null);
  auditDiffRows = signal<Array<{ field: string; oldVal: string; newVal: string; changed: boolean }>>([]);

  auditEntityFilter = signal<string>('');
  auditActionFilter = signal<string>('');
  auditFrom = signal<string>('');
  auditTo = signal<string>('');
  showAllAuditFields = signal<boolean>(false);

  bankForm = this.fb.group({
    name: ['', Validators.required],
    bankName: [''],
    iban: [''],
    currencyCode: [this.baseCurrency(), Validators.required],
    accountKind: ['BANK' as AccountKind, Validators.required],
    glAccountId: [null as number | null, Validators.required]
  });

  taxForm = this.fb.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    taxType: ['STANDARD' as TaxType, Validators.required],
    rate: [5, Validators.required]
  });

  fxForm = this.fb.group({
    fromCurrency: ['USD', Validators.required],
    toCurrency: [this.baseCurrency(), Validators.required],
    rateDate: [new Date().toISOString().substring(0, 10), Validators.required],
    rate: [3.6725, Validators.required]
  });

  catForm = this.fb.group({
    name: ['', Validators.required],
    accountId: [null as number | null, Validators.required],
    limitPerClaim: [null as number | null],
    receiptRequired: [true]
  });

  itemCatForm = this.fb.group({
    name: ['', Validators.required],
    parentId: [null as number | null],
    incomeAccountId: [null as number | null],
    inventoryAccountId: [null as number | null],
    cogsAccountId: [null as number | null]
  });

  whForm = this.fb.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    address: [''],
    isDefault: [false]
  });

  stageForm = this.fb.group({
    name: ['', Validators.required],
    sortOrder: [10, Validators.required],
    probabilityPct: [50, Validators.required],
    stageType: ['OPEN' as 'OPEN' | 'WON' | 'LOST', Validators.required]
  });

  incomeAccounts = computed<Account[]>(() =>
    this.accounts().filter(a => !a.isGroup && a.accountType === 'INCOME')
  );

  assetAccounts = computed<Account[]>(() =>
    this.accounts().filter(a => !a.isGroup && a.accountType === 'ASSET')
  );

  expenseAccounts = computed<Account[]>(() =>
    this.accounts().filter(a => !a.isGroup && a.accountType === 'EXPENSE')
  );

  availableParentItemCategories = computed<ItemCategory[]>(() => {
    const editingId = this.editingItemCategoryId();
    return this.itemCategories().filter(c => c.id !== editingId);
  });

  ngOnInit(): void {
    if (this.authService.hasAnyPermission(['ACCOUNT_VIEW', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.settingsService.getAccounts().subscribe(res => this.accounts.set(res.content || []));
    }
    if (this.authService.hasAnyPermission(['BANK_RECONCILE', 'COMPANY_VIEW', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadBanks();
    }
    if (this.authService.hasAnyPermission(['TAX_RATE_VIEW', 'TAX_RATE_EDIT', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadTaxes();
    }
    if (this.authService.hasAnyPermission(['CURRENCY_VIEW', 'CURRENCY_EDIT', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadCurrencies();
    }
    if (this.authService.hasAnyPermission(['EXPENSE_VIEW', 'EXPENSE_CREATE', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadCategories();
    }
    if (this.authService.hasAnyPermission(['ITEM_VIEW', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadItemCategories();
      this.loadWarehouses();
    }
    if (this.authService.hasAnyPermission(['OPPORTUNITY_VIEW', 'CRM_VIEW_ALL', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadStages();
    }
    if (this.authService.hasAnyPermission(['COMPANY_VIEW', 'SETTINGS_VIEW', 'SETTINGS_EDIT'])) {
      this.loadNumberSeries();
    }
  }

  getAccountLabel(id?: number): string {
    if (!id) return '-';
    const acc = this.accounts().find(a => a.id === id);
    return acc ? `${acc.code} - ${acc.name}` : `#${id}`;
  }

  loadBanks(): void { this.settingsService.getBankAccounts().subscribe(r => this.bankAccounts.set(r || [])); }
  loadTaxes(): void { this.settingsService.getTaxRates().subscribe(r => this.taxRates.set(r || [])); }
  loadCurrencies(): void {
    this.settingsService.getCurrencies().subscribe(r => this.currencies.set(r || []));
    this.settingsService.getExchangeRates().subscribe(r => this.exchangeRates.set(r || []));
  }
  loadCategories(): void { this.settingsService.getExpenseCategories().subscribe(r => this.categories.set(r || [])); }
  loadItemCategories(): void { this.inventoryService.getCategories().subscribe(r => this.itemCategories.set(r || [])); }
  loadWarehouses(): void { this.settingsService.getWarehouses().subscribe(r => this.warehouses.set(r || [])); }
  loadStages(): void { this.settingsService.getCrmStages().subscribe(r => this.crmStages.set(r || [])); }
  loadNumberSeries(): void {
    this.settingsService.getNumberSeries().subscribe(r => {
      const list = r || [];
      this.originalSeriesSnapshot.clear();
      list.forEach(ns => this.originalSeriesSnapshot.set(ns.id, `${ns.prefix}|${ns.nextNumber}|${ns.padding}`));
      this.numberSeries.set(list);
    });
  }

  isSeriesDirty(ns: NumberSeriesItem): boolean {
    const orig = this.originalSeriesSnapshot.get(ns.id);
    if (!orig) return false;
    return orig !== `${ns.prefix}|${ns.nextNumber}|${ns.padding}`;
  }

  loadAuditLogs(page: number = 0): void {
    this.auditLoading.set(true);
    this.settingsService
      .getAuditLogs(
        this.auditEntityFilter().trim() || undefined,
        this.auditFrom() || undefined,
        this.auditTo() || undefined,
        page,
        this.auditActionFilter() || undefined
      )
      .subscribe({
        next: res => {
          this.auditLogs.set(res.content || []);
          this.auditPage.set(res.page ?? page);
          this.auditTotalPages.set(res.totalPages ?? 1);
          this.auditTotalElements.set(res.totalElements ?? (res.content?.length || 0));
          this.auditLoading.set(false);
        },
        error: () => this.auditLoading.set(false)
      });
  }

  resetAuditFilters(): void {
    this.auditEntityFilter.set('');
    this.auditActionFilter.set('');
    this.auditFrom.set('');
    this.auditTo.set('');
    this.loadAuditLogs(0);
  }

  private readonly ignoredAuditFields = new Set([
    'id', 'version', 'createdat', 'updatedat', 'createdby', 'updatedby', 'companyid',
    'zatcasignedxml', 'zatcaqrcode'
  ]);
  private readonly recordRefKeys = [
    'invoiceNo', 'deliveryNo', 'entryNo', 'billNo', 'quotationNo', 'receiptNo',
    'paymentNo', 'voucherNo', 'creditNoteNo', 'debitNoteNo', 'transferNo',
    'adjustmentNo', 'legalName', 'code', 'name', 'title'
  ];

  getAuditRecordRef(log: AuditLogItem): string {
    const newObj = this.safeParseObject(log.newValues);
    const oldObj = this.safeParseObject(log.oldValues);
    for (const key of this.recordRefKeys) {
      const val = newObj[key] ?? oldObj[key];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return `#${log.entityId}`;
  }

  getAuditActionClass(action: string): string {
    const a = (action || '').toUpperCase();
    if (a === 'FAILED') return 'pill-failed';
    if (a === 'POST') return 'pill-post';
    if (a === 'VOID') return 'pill-void';
    if (a === 'APPROVE') return 'pill-approve';
    if (a === 'REJECT') return 'pill-reject';
    if (a === 'CONVERT') return 'pill-convert';
    if (a.includes('CREATE') || a.includes('INSERT') || a.includes('ADD')) return 'pill-create';
    if (a.includes('DELETE') || a.includes('REMOVE')) return 'pill-delete';
    if (a.includes('UPDATE') || a.includes('EDIT') || a.includes('REVERSE')) return 'pill-update';
    return 'pill-neutral';
  }

  getAuditSummary(log: AuditLogItem): string {
    if ((log.action || '').toUpperCase() === 'FAILED') {
      const errObj = this.safeParseObject(log.newValues);
      const code = errObj['errorCode'] ? `[${errObj['errorCode']}] ` : '';
      const reason = errObj['reason'] || 'Action failed';
      const method = errObj['method'] ? `${errObj['method']} ` : '';
      const endpoint = errObj['endpoint'] ? ` (${method}${errObj['endpoint']})` : '';
      return `${code}${reason}${endpoint}`;
    }

    const rows = this.buildDiffRows(log);
    const changed = rows.filter(r => r.changed);
    if (!changed.length) {
      return rows.length ? `${rows.length} field(s) recorded` : '-';
    }
    const noisySummaryFields = new Set(['zatcaHash', 'zatcaUuid', 'zatcaQrCode', 'zatcaIcv', 'zatcaPrevHash', 'zatcaSignedXml']);
    const meaningful = changed.filter(r => !noisySummaryFields.has(r.field));
    const pool = meaningful.length ? meaningful : changed;
    const priorityOrder = ['status', 'zatcaStatus', 'zatcaError'];
    const ordered = [...pool].sort((a, b) => {
      const ia = priorityOrder.indexOf(a.field);
      const ib = priorityOrder.indexOf(b.field);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
    const preview = ordered.slice(0, 2).map(r => {
      const label = this.formatAuditFieldLabel(r.field);
      if (r.oldVal === '—') return `${label}: ${r.newVal}`;
      if (r.newVal === '—') return `${label}: ${r.oldVal} (removed)`;
      return `${label}: ${r.oldVal} → ${r.newVal}`;
    });
    const suffix = ordered.length > 2 ? ` (+${ordered.length - 2} more)` : '';
    return preview.join(', ') + suffix;
  }

  openAuditDetail(log: AuditLogItem): void {
    this.selectedAuditLog.set(log);
    const rows = this.buildDiffRows(log);
    this.auditDiffRows.set(rows);
    const hasChanges = rows.some(r => r.changed);
    this.showAllAuditFields.set(!hasChanges || (log.action || '').toUpperCase() === 'CREATE');
  }

  hasChangedAuditRows(): boolean {
    return this.auditDiffRows().some(r => r.changed);
  }

  changedAuditRowCount(): number {
    return this.auditDiffRows().filter(r => r.changed).length;
  }

  visibleAuditDiffRows(): Array<{ field: string; oldVal: string; newVal: string; changed: boolean }> {
    const rows = this.auditDiffRows();
    if (this.showAllAuditFields() || !this.hasChangedAuditRows()) {
      return rows;
    }
    return rows.filter(r => r.changed);
  }

  getFailedAuditDetail(log: AuditLogItem): { method: string; endpoint: string; status: string; errorCode: string; reason: string } | null {
    if ((log.action || '').toUpperCase() !== 'FAILED') return null;
    const obj = this.safeParseObject(log.newValues);
    return {
      method: String(obj['method'] || 'POST'),
      endpoint: String(obj['endpoint'] || ''),
      status: String(obj['status'] || 'ERROR'),
      errorCode: String(obj['errorCode'] || 'FAILED'),
      reason: String(obj['reason'] || 'Action failed')
    };
  }

  formatAuditFieldLabel(field: string): string {
    if (!field) return '';
    return field
      .replace(/zatca/gi, 'ZATCA ')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/^./, c => c.toUpperCase())
      .trim();
  }

  closeAuditDetail(): void {
    this.selectedAuditLog.set(null);
    this.auditDiffRows.set([]);
  }

  formatPrettyJson(raw?: string): string {
    if (!raw) return '';
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }

  private buildDiffRows(log: AuditLogItem): Array<{ field: string; oldVal: string; newVal: string; changed: boolean }> {
    const oldObj = this.safeParseObject(log.oldValues);
    const newObj = this.safeParseObject(log.newValues);
    const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]))
      .filter(k => !this.ignoredAuditFields.has(k.toLowerCase()));
    if (!keys.length) {
      if (log.oldValues || log.newValues) {
        return [{
          field: 'payload',
          oldVal: log.oldValues || '—',
          newVal: log.newValues || '—',
          changed: log.oldValues !== log.newValues
        }];
      }
      return [];
    }
    return keys
      .map(key => {
        const hasOld = Object.prototype.hasOwnProperty.call(oldObj, key);
        const hasNew = Object.prototype.hasOwnProperty.call(newObj, key);
        const oldVal = hasOld ? this.formatAuditValue(oldObj[key]) : '—';
        const newVal = hasNew ? this.formatAuditValue(newObj[key]) : '—';
        return { field: key, oldVal, newVal, changed: oldVal !== newVal };
      })
      .sort((a, b) => Number(b.changed) - Number(a.changed));
  }

  private safeParseObject(raw?: string): Record<string, unknown> {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  private formatAuditValue(val: unknown): string {
    if (val === null || val === undefined || val === '') return '—';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }

  editBank(b: BankAccount): void {
    this.editingBankId.set(b.id);
    this.bankForm.patchValue({
      name: b.name,
      bankName: b.bankName || '',
      iban: b.iban || '',
      currencyCode: b.currencyCode,
      accountKind: b.accountKind,
      glAccountId: b.glAccountId
    });
    this.bankForm.markAsPristine();
  }

  cancelBankEdit(): void {
    this.editingBankId.set(null);
    this.bankForm.reset({ currencyCode: this.baseCurrency(), accountKind: 'BANK' });
  }

  private markSaved(key: string, message: string): void {
    this.savingMaster.set(false);
    this.recentlySavedKey.set(key);
    this.inlineSaveSuccess.set(message);
    this.notification.success(message);
    setTimeout(() => {
      if (this.recentlySavedKey() === key) this.recentlySavedKey.set(null);
      if (this.inlineSaveSuccess() === message) this.inlineSaveSuccess.set(null);
    }, 2800);
  }

  saveBank(): void {
    if (this.bankForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.bankForm.getRawValue();
    const payload = {
      name: raw.name!,
      bankName: raw.bankName || undefined,
      iban: raw.iban || undefined,
      currencyCode: raw.currencyCode!.toUpperCase(),
      accountKind: raw.accountKind!,
      glAccountId: raw.glAccountId!,
      isActive: true
    };
    const editId = this.editingBankId();
    const req$ = editId
      ? this.settingsService.updateBankAccount(editId, payload)
      : this.settingsService.createBankAccount(payload);
    req$.subscribe({
      next: res => {
        this.markSaved(`bank-${res.id}`, editId ? 'Bank account updated' : 'Bank account added');
        this.cancelBankEdit();
        this.loadBanks();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  editTax(t: TaxRate): void {
    this.editingTaxId.set(t.id);
    this.taxForm.patchValue({
      code: t.code,
      name: t.name,
      taxType: t.taxType,
      rate: t.rate
    });
    this.taxForm.markAsPristine();
  }

  cancelTaxEdit(): void {
    this.editingTaxId.set(null);
    this.taxForm.reset({ taxType: 'STANDARD', rate: 15 });
  }

  saveTax(): void {
    if (this.taxForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.taxForm.getRawValue();
    const payload = {
      code: raw.code!,
      name: raw.name!,
      taxType: raw.taxType!,
      rate: Number(raw.rate),
      isActive: true
    };
    const editId = this.editingTaxId();
    const req$ = editId
      ? this.settingsService.updateTaxRate(editId, payload)
      : this.settingsService.createTaxRate(payload);
    req$.subscribe({
      next: res => {
        this.markSaved(`tax-${res.id}`, editId ? 'Tax rate updated' : 'Tax rate created');
        this.cancelTaxEdit();
        this.loadTaxes();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  saveFx(): void {
    if (this.fxForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.fxForm.getRawValue();
    this.settingsService.setExchangeRate({
      fromCurrency: raw.fromCurrency!,
      toCurrency: raw.toCurrency!,
      rateDate: raw.rateDate!,
      rate: Number(raw.rate)
    }).subscribe({
      next: () => {
        this.markSaved('fx', 'Exchange rate recorded');
        this.loadCurrencies();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  editCategory(c: ExpenseCategory): void {
    this.editingCategoryId.set(c.id);
    this.catForm.patchValue({
      name: c.name,
      accountId: c.accountId,
      limitPerClaim: c.limitPerClaim ?? null,
      receiptRequired: !!c.receiptRequired
    });
    this.catForm.markAsPristine();
  }

  cancelCategoryEdit(): void {
    this.editingCategoryId.set(null);
    this.catForm.reset({ receiptRequired: true });
  }

  saveCategory(): void {
    if (this.catForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.catForm.getRawValue();
    const payload = {
      name: raw.name!,
      accountId: raw.accountId!,
      limitPerClaim: raw.limitPerClaim ? Number(raw.limitPerClaim) : undefined,
      receiptRequired: !!raw.receiptRequired,
      isActive: true
    };
    const editId = this.editingCategoryId();
    const req$ = editId
      ? this.settingsService.updateExpenseCategory(editId, payload)
      : this.settingsService.createExpenseCategory(payload);
    req$.subscribe({
      next: res => {
        this.markSaved(`cat-${res.id}`, editId ? 'Expense category updated' : 'Expense category created');
        this.cancelCategoryEdit();
        this.loadCategories();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  editItemCategory(ic: ItemCategory): void {
    this.editingItemCategoryId.set(ic.id);
    this.itemCatForm.patchValue({
      name: ic.name,
      parentId: ic.parentId ?? null,
      incomeAccountId: ic.incomeAccountId ?? null,
      inventoryAccountId: ic.inventoryAccountId ?? null,
      cogsAccountId: ic.cogsAccountId ?? null
    });
    this.itemCatForm.markAsPristine();
  }

  cancelItemCategoryEdit(): void {
    this.editingItemCategoryId.set(null);
    this.itemCatForm.reset({
      name: '',
      parentId: null,
      incomeAccountId: null,
      inventoryAccountId: null,
      cogsAccountId: null
    });
  }

  saveItemCategory(): void {
    if (this.itemCatForm.invalid) return;
    const raw = this.itemCatForm.getRawValue();
    const payload: ItemCategoryRequest = {
      name: raw.name!.trim(),
      parentId: raw.parentId ?? undefined,
      incomeAccountId: raw.incomeAccountId ?? undefined,
      inventoryAccountId: raw.inventoryAccountId ?? undefined,
      cogsAccountId: raw.cogsAccountId ?? undefined
    };

    const editingId = this.editingItemCategoryId();
    const req$ = editingId
      ? this.inventoryService.updateCategory(editingId, payload)
      : this.inventoryService.createCategory(payload);

    this.savingMaster.set(true);
    req$.subscribe({
      next: (res) => {
        this.markSaved(`item-cat-${res.id}`, editingId ? 'Item category updated' : 'Item category created');
        this.cancelItemCategoryEdit();
        this.loadItemCategories();
      },
      error: (err) => {
        this.savingMaster.set(false);
        this.notification.error(err?.error?.message || 'Failed to save item category');
      }
    });
  }

  deleteItemCategory(ic: ItemCategory): void {
    if (!confirm(`Delete item category "${ic.name}"?`)) return;
    this.inventoryService.deleteCategory(ic.id).subscribe({
      next: () => {
        this.notification.success('Item category deleted');
        if (this.editingItemCategoryId() === ic.id) {
          this.cancelItemCategoryEdit();
        }
        this.loadItemCategories();
      },
      error: (err) => {
        this.notification.error(err?.error?.message || 'Cannot delete item category (it may be in use)');
      }
    });
  }

  editWarehouse(w: Warehouse): void {
    this.editingWarehouseId.set(w.id);
    this.whForm.patchValue({
      code: w.code,
      name: w.name,
      address: w.address || '',
      isDefault: !!w.isDefault
    });
    this.whForm.markAsPristine();
  }

  cancelWarehouseEdit(): void {
    this.editingWarehouseId.set(null);
    this.whForm.reset({ isDefault: false });
  }

  saveWarehouse(): void {
    if (this.whForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.whForm.getRawValue();
    const payload = {
      code: raw.code!,
      name: raw.name!,
      address: raw.address || undefined,
      isDefault: !!raw.isDefault,
      isActive: true
    };
    const editId = this.editingWarehouseId();
    const req$ = editId
      ? this.settingsService.updateWarehouse(editId, payload)
      : this.settingsService.createWarehouse(payload);
    req$.subscribe({
      next: res => {
        this.markSaved(`wh-${res.id}`, editId ? 'Warehouse updated' : 'Warehouse created');
        this.cancelWarehouseEdit();
        this.loadWarehouses();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  editStage(s: CrmStageItem): void {
    this.editingStageId.set(s.id);
    this.stageForm.patchValue({
      name: s.name,
      sortOrder: s.sortOrder,
      probabilityPct: s.probabilityPct,
      stageType: s.stageType
    });
    this.stageForm.markAsPristine();
  }

  cancelStageEdit(): void {
    this.editingStageId.set(null);
    this.stageForm.reset({ sortOrder: 10, probabilityPct: 50, stageType: 'OPEN' });
  }

  saveStage(): void {
    if (this.stageForm.invalid || this.savingMaster()) return;
    this.savingMaster.set(true);
    const raw = this.stageForm.getRawValue();
    const payload = {
      name: raw.name!,
      sortOrder: Number(raw.sortOrder),
      probabilityPct: Number(raw.probabilityPct),
      stageType: raw.stageType!
    };
    const editId = this.editingStageId();
    const req$ = editId
      ? this.settingsService.updateCrmStage(editId, payload)
      : this.settingsService.createCrmStage(payload);
    req$.subscribe({
      next: res => {
        this.markSaved(`stage-${res.id}`, editId ? 'Pipeline stage updated' : 'Pipeline stage added');
        this.cancelStageEdit();
        this.loadStages();
      },
      error: () => this.savingMaster.set(false)
    });
  }

  saveSeries(ns: NumberSeriesItem): void {
    if (this.savingMaster()) return;
    this.savingMaster.set(true);
    this.settingsService
      .updateNumberSeries(ns.id, { prefix: ns.prefix, nextNumber: Number(ns.nextNumber), padding: Number(ns.padding) })
      .subscribe({
        next: () => {
          this.markSaved(`series-${ns.id}`, `Updated number series for ${ns.docType}`);
          this.loadNumberSeries();
        },
        error: () => this.savingMaster.set(false)
      });
  }
}
