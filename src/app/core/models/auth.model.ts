import { User } from './user.model';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
  permissions: string[];
  impersonatedBy?: number | null;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
}

export interface CompanyProfile {
  id: number;
  code: string;
  legalName: string;
  legalNameAr?: string;
  trn?: string;
  countryCode: string;
  baseCurrency: string;
  fiscalYearStartMonth: number;
  address?: string;
  addressAr?: string;
  email?: string;
  phone?: string;
  logoPath?: string;
  isActive: boolean;
  allowNegativeStock?: boolean;
  crNumber?: string;
  streetName?: string;
  buildingNumber?: string;
  district?: string;
  city?: string;
  postalCode?: string;
}

export interface MeResponse {
  user: User;
  company: CompanyProfile;
  permissions: string[];
  impersonatedBy?: number | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface RegisterCompanyRequest {
  companyCode: string;
  legalName: string;
  trn?: string;
  countryCode?: string;
  baseCurrency?: string;
  fiscalYearStartMonth?: number;
  adminFullName: string;
  adminEmail: string;
  password: string;
}

