import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CompanyProfile } from '../../core/models/auth.model';
import { User } from '../../core/models/user.model';
import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'app-super-admin-console',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="sa-page">
      <div class="sa-header">
        <div>
          <h2>Developer Super Admin Console</h2>
          <p class="subtitle">Switch across any company in this database or log in as any user account.</p>
        </div>
        <input
          type="text"
          class="sa-search"
          placeholder="Search company by name or code..."
          [ngModel]="searchTerm()"
          (ngModelChange)="searchTerm.set($event)"
        />
      </div>

      <div class="sa-card">
        <table class="sa-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Legal Name</th>
              <th>Country / Currency</th>
              <th>Status</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let c of filteredCompanies()">
              <td class="font-mono">{{ c.code }}</td>
              <td>
                <strong>{{ c.legalName }}</strong>
                <span *ngIf="authService.currentCompany()?.id === c.id" class="badge-current">Active</span>
              </td>
              <td>{{ c.countryCode }} • {{ c.baseCurrency }}</td>
              <td>
                <span class="status-pill" [class.active]="c.isActive">{{ c.isActive ? 'Active' : 'Inactive' }}</span>
              </td>
              <td class="text-right">
                <div class="sa-actions">
                  <button
                    class="btn-sm btn-primary"
                    [disabled]="busy() || authService.currentCompany()?.id === c.id"
                    (click)="switchToCompany(c)"
                  >
                    Switch Company
                  </button>
                  <button
                    class="btn-sm btn-outline"
                    [disabled]="busy()"
                    (click)="openCompanyUsers(c)"
                  >
                    Users / Login As
                  </button>
                </div>
              </td>
            </tr>
            <tr *ngIf="filteredCompanies().length === 0">
              <td colspan="5" class="empty-row">No companies found.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Company Users / Impersonation Modal -->
      <div class="modal-backdrop" *ngIf="selectedCompany()">
        <div class="modal-card">
          <div class="modal-header">
            <h3>Users in {{ selectedCompany()!.legalName }} ({{ selectedCompany()!.code }})</h3>
            <button class="close-btn" (click)="selectedCompany.set(null)">&times;</button>
          </div>
          <div class="modal-body">
            <div *ngIf="loadingUsers()" class="loading-text">Loading users...</div>
            <table class="sa-table" *ngIf="!loadingUsers()">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th class="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let u of companyUsers()">
                  <td>{{ u.fullName }}</td>
                  <td>{{ u.email }}</td>
                  <td>
                    <span class="role-badge" *ngFor="let r of (u.roles || [])">{{ r }}</span>
                    <span class="role-badge super" *ngIf="u.isSuperAdmin">SUPER_ADMIN</span>
                  </td>
                  <td>{{ u.status }}</td>
                  <td class="text-right">
                    <button
                      class="btn-sm btn-primary"
                      [disabled]="busy() || authService.currentUser()?.id === u.id"
                      (click)="impersonate(u)"
                    >
                      Login As
                    </button>
                  </td>
                </tr>
                <tr *ngIf="companyUsers().length === 0">
                  <td colspan="5" class="empty-row">No users in this company.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .sa-page { padding: 1.5rem; max-width: 1200px; margin: 0 auto; }
    .sa-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
    .sa-header h2 { margin: 0; font-size: 1.4rem; }
    .subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.9rem; }
    .sa-search { padding: 0.5rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; min-width: 260px; }
    .sa-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; overflow-x: auto; }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .sa-table th, .sa-table td { padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; text-align: left; }
    .sa-table th { background: #f8fafc; font-weight: 600; color: #475569; }
    .text-right { text-align: right !important; }
    .sa-actions { display: inline-flex; gap: 0.5rem; }
    .btn-sm { padding: 0.35rem 0.7rem; border-radius: 5px; font-size: 0.82rem; cursor: pointer; border: 1px solid transparent; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-outline { background: #fff; color: #334155; border-color: #cbd5e1; }
    .badge-current { margin-left: 0.5rem; padding: 0.15rem 0.45rem; background: #dcfce7; color: #166534; border-radius: 999px; font-size: 0.75rem; }
    .status-pill { padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.75rem; background: #f1f5f9; color: #475569; }
    .status-pill.active { background: #dcfce7; color: #166534; }
    .role-badge { display: inline-block; padding: 0.15rem 0.45rem; background: #e2e8f0; border-radius: 4px; font-size: 0.75rem; margin-right: 0.25rem; }
    .role-badge.super { background: #fef3c7; color: #92400e; }
    .empty-row, .loading-text { text-align: center; color: #64748b; padding: 1.5rem; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 1rem; }
    .modal-card { background: #fff; border-radius: 10px; width: 100%; max-width: 820px; max-height: 85vh; display: flex; flex-direction: column; overflow: hidden; }
    .modal-header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0; }
    .modal-header h3 { margin: 0; font-size: 1.1rem; }
    .close-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #64748b; }
    .modal-body { padding: 1rem 1.25rem; overflow-y: auto; }
  `]
})
export class SuperAdminConsoleComponent implements OnInit {
  public authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);

  companies = signal<CompanyProfile[]>([]);
  searchTerm = signal('');
  selectedCompany = signal<CompanyProfile | null>(null);
  companyUsers = signal<User[]>([]);
  loadingUsers = signal(false);
  busy = signal(false);

  filteredCompanies = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    if (!term) return this.companies();
    return this.companies().filter(
      c => c.legalName.toLowerCase().includes(term) || c.code.toLowerCase().includes(term)
    );
  });

  ngOnInit(): void {
    this.authService.listAllCompanies().subscribe({
      next: list => this.companies.set(list),
      error: () => this.notificationService.error('Failed to load companies')
    });
  }

  switchToCompany(company: CompanyProfile): void {
    this.busy.set(true);
    this.authService.switchCompany(company.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.notificationService.success(`Switched active company to ${company.legalName}`);
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.busy.set(false);
        this.notificationService.error('Failed to switch company');
      }
    });
  }

  openCompanyUsers(company: CompanyProfile): void {
    this.selectedCompany.set(company);
    this.loadingUsers.set(true);
    this.authService.listCompanyUsers(company.id).subscribe({
      next: page => {
        this.companyUsers.set(page.content || []);
        this.loadingUsers.set(false);
      },
      error: () => {
        this.loadingUsers.set(false);
        this.notificationService.error('Failed to load company users');
      }
    });
  }

  impersonate(user: User): void {
    this.busy.set(true);
    this.authService.impersonateUser(user.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.selectedCompany.set(null);
        this.notificationService.success(`Logged in as ${user.fullName}`);
        this.router.navigate([this.authService.getDefaultLandingRoute()]);
      },
      error: () => {
        this.busy.set(false);
        this.notificationService.error('Failed to impersonate user');
      }
    });
  }
}
