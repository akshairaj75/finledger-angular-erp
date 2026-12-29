import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  BehaviorSubject,
  Observable,
  catchError,
  filter,
  finalize,
  map,
  of,
  switchMap,
  take,
  tap,
  throwError
} from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthResponse,
  ChangePasswordRequest,
  CompanyProfile,
  LoginRequest,
  MeResponse,
  RegisterCompanyRequest,
  TokenResponse
} from '../models/auth.model';
import { User } from '../models/user.model';
import { TokenStorageService } from './token-storage.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private rawHttp = new HttpClient(inject(HttpBackend));
  private tokenStorage = inject(TokenStorageService);
  private router = inject(Router);
  private base = `${environment.apiBaseUrl}/auth`;

  private currentUserSignal = signal<User | null>(null);
  private currentCompanySignal = signal<CompanyProfile | null>(null);
  private permissionsSignal = signal<Set<string>>(new Set());
  private impersonatedBySignal = signal<number | null>(null);

  private isRefreshing = false;
  private refreshTokenSubject = new BehaviorSubject<string | null>(null);

  public readonly currentUser = this.currentUserSignal.asReadonly();
  public readonly currentCompany = this.currentCompanySignal.asReadonly();
  public readonly baseCurrency = computed<string>(() => this.currentCompanySignal()?.baseCurrency || 'SAR');
  public readonly permissions = this.permissionsSignal.asReadonly();
  public readonly isAuthenticated = computed(() => !!this.currentUserSignal());
  public readonly isSuperAdmin = computed(() => !!this.currentUserSignal()?.isSuperAdmin);
  public readonly isImpersonating = computed(() => this.impersonatedBySignal() !== null);

  /**
   * Restores user session and company metadata on application bootstrap.
   */
  initializeSession(): Observable<void> {
    const accessToken = this.tokenStorage.getAccessToken();
    const refreshToken = this.tokenStorage.getRefreshToken();

    if (!accessToken && !refreshToken) {
      return of(void 0);
    }

    if (accessToken) {
      return this.fetchMeRaw(accessToken).pipe(
        catchError(() => {
          if (refreshToken) {
            return this.refreshToken().pipe(
              switchMap(res => this.fetchMeRaw(res.accessToken)),
              catchError(() => {
                this.clearSession();
                return of(void 0);
              })
            );
          }
          this.clearSession();
          return of(void 0);
        })
      );
    }

    return this.refreshToken().pipe(
      switchMap(res => this.fetchMeRaw(res.accessToken)),
      catchError(() => {
        this.clearSession();
        return of(void 0);
      })
    );
  }

  login(request: LoginRequest): Observable<MeResponse> {
    return this.rawHttp.post<AuthResponse>(`${this.base}/login`, request).pipe(
      switchMap(res => this.establishSession(res))
    );
  }

  registerCompany(request: RegisterCompanyRequest): Observable<MeResponse> {
    return this.rawHttp.post<AuthResponse>(`${this.base}/register`, request).pipe(
      switchMap(res => this.establishSession(res))
    );
  }

  private establishSession(res: AuthResponse): Observable<MeResponse> {
    this.tokenStorage.setAccessToken(res.accessToken);
    this.tokenStorage.setRefreshToken(res.refreshToken);
    this.currentUserSignal.set(res.user);
    this.permissionsSignal.set(new Set(res.permissions || []));
    this.impersonatedBySignal.set(res.impersonatedBy ?? null);

    return this.rawHttp
      .get<MeResponse>(`${this.base}/me`, {
        headers: { Authorization: `Bearer ${res.accessToken}` }
      })
      .pipe(
        tap(me => {
          this.currentUserSignal.set(me.user);
          this.currentCompanySignal.set(me.company);
          this.permissionsSignal.set(new Set(me.permissions || []));
          this.impersonatedBySignal.set(me.impersonatedBy ?? null);
        }),
        catchError(() =>
          of({
            user: res.user,
            company: {
              id: res.user.companyId || 1,
              code: 'BSB',
              legalName: 'Company',
              countryCode: 'SA',
              baseCurrency: 'SAR',
              fiscalYearStartMonth: 1,
              isActive: true
            },
            permissions: res.permissions
          } as MeResponse)
        )
      );
  }

  /**
   * Coordinates concurrent 401 responses so refresh token rotation executes once.
   */
  refreshToken(): Observable<TokenResponse> {
    const refresh = this.tokenStorage.getRefreshToken();
    if (!refresh) {
      return throwError(() => new Error('No refresh token available'));
    }

    if (this.isRefreshing) {
      return this.refreshTokenSubject.pipe(
        filter((token): token is string => token !== null),
        take(1),
        map(accessToken => ({
          accessToken,
          refreshToken: this.tokenStorage.getRefreshToken() || ''
        }))
      );
    }

    this.isRefreshing = true;
    this.refreshTokenSubject.next(null);

    return this.rawHttp.post<TokenResponse>(`${this.base}/refresh`, { refreshToken: refresh }).pipe(
      tap(res => {
        this.tokenStorage.setAccessToken(res.accessToken);
        this.tokenStorage.setRefreshToken(res.refreshToken);
        this.refreshTokenSubject.next(res.accessToken);
      }),
      catchError(err => {
        this.clearSession();
        return throwError(() => err);
      }),
      finalize(() => {
        this.isRefreshing = false;
      })
    );
  }

  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.post<void>(`${this.base}/change-password`, request);
  }

  reloadProfile(): Observable<MeResponse> {
    return this.http.get<MeResponse>(`${this.base}/me`).pipe(
      tap(me => {
        this.currentUserSignal.set(me.user);
        this.currentCompanySignal.set(me.company);
        this.permissionsSignal.set(new Set(me.permissions || []));
        this.impersonatedBySignal.set(me.impersonatedBy ?? null);
      })
    );
  }

  listAllCompanies(): Observable<CompanyProfile[]> {
    return this.http.get<CompanyProfile[]>(`${environment.apiBaseUrl}/super-admin/companies`);
  }

  listCompanyUsers(companyId: number): Observable<{ content: User[] }> {
    return this.http.get<{ content: User[] }>(`${environment.apiBaseUrl}/super-admin/companies/${companyId}/users?size=100`);
  }

  switchCompany(companyId: number): Observable<MeResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/super-admin/switch-company/${companyId}`, {})
      .pipe(switchMap(res => this.establishSession(res)));
  }

  impersonateUser(userId: number): Observable<MeResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/super-admin/impersonate/${userId}`, {})
      .pipe(switchMap(res => this.establishSession(res)));
  }

  exitImpersonation(): Observable<MeResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/super-admin/exit-impersonation`, {})
      .pipe(switchMap(res => this.establishSession(res)));
  }

  logout(redirectToLogin: boolean = true): void {
    const refreshToken = this.tokenStorage.getRefreshToken();
    if (refreshToken) {
      this.rawHttp
        .post(`${this.base}/logout`, { refreshToken })
        .pipe(catchError(() => of(void 0)))
        .subscribe();
    }

    this.clearSession();
    if (redirectToLogin) {
      this.router.navigate(['/login']);
    }
  }

  clearSession(): void {
    this.tokenStorage.clearTokens();
    this.currentUserSignal.set(null);
    this.currentCompanySignal.set(null);
    this.permissionsSignal.set(new Set());
    this.impersonatedBySignal.set(null);
  }

  hasPermission(permission: string): boolean {
    return this.permissionsSignal().has(permission);
  }

  hasAnyPermission(permissions: string[]): boolean {
    if (!permissions || permissions.length === 0) {
      return true;
    }
    const granted = this.permissionsSignal();
    return permissions.some(p => granted.has(p));
  }

  getDefaultLandingRoute(): string {
    const candidates: Array<{ route: string; perms: string[] }> = [
      { route: '/dashboard', perms: ['DASHBOARD_VIEW', 'REPORT_VIEW'] },
      { route: '/sales', perms: ['INVOICE_VIEW', 'INVOICE_CREATE', 'RECEIPT_VIEW', 'CUSTOMER_VIEW'] },
      { route: '/purchases', perms: ['BILL_VIEW', 'PAYMENT_VIEW', 'VENDOR_VIEW'] },
      { route: '/inventory', perms: ['ITEM_VIEW', 'STOCK_ADJUST', 'STOCK_TRANSFER'] },
      { route: '/crm', perms: ['LEAD_VIEW', 'OPPORTUNITY_VIEW', 'QUOTATION_VIEW', 'CRM_VIEW_ALL'] },
      { route: '/expenses', perms: ['EXPENSE_VIEW', 'EXPENSE_CREATE', 'EXPENSE_APPROVE', 'EXPENSE_REIMBURSE'] },
      { route: '/accounting', perms: ['JOURNAL_VIEW', 'LEDGER_VIEW', 'ACCOUNT_VIEW'] },
      { route: '/banking', perms: ['BANK_RECONCILE'] },
      { route: '/reports', perms: ['REPORT_VIEW', 'LEDGER_VIEW'] },
      { route: '/settings', perms: ['COMPANY_VIEW', 'COMPANY_EDIT', 'SETTINGS_VIEW', 'SETTINGS_EDIT', 'USER_VIEW', 'ROLE_VIEW', 'ACCOUNT_VIEW'] }
    ];
    for (const c of candidates) {
      if (this.hasAnyPermission(c.perms)) {
        return c.route;
      }
    }
    return '/unauthorized';
  }

  private fetchMeRaw(accessToken: string): Observable<void> {
    return this.rawHttp
      .get<MeResponse>(`${this.base}/me`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      })
      .pipe(
        tap(me => {
          this.currentUserSignal.set(me.user);
          this.currentCompanySignal.set(me.company);
          this.permissionsSignal.set(new Set(me.permissions || []));
          this.impersonatedBySignal.set(me.impersonatedBy ?? null);
        }),
        map(() => void 0)
      );
  }
}

