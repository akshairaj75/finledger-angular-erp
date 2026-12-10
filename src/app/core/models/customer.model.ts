export type CustomerType = 'BUSINESS' | 'INDIVIDUAL';

export interface Customer {
  id: number;
  companyId: number;
  code: string;
  name: string;
  trn?: string;
  email?: string;
  phone?: string;
  billingAddress?: string;
  countryCode?: string;
  currencyCode: string;
  paymentTermsDays?: number;
  creditLimit?: number;
  arAccountId: number;
  accountManagerId?: number;
  sourceLeadId?: number;
  isActive: boolean;
  streetName?: string;
  buildingNumber?: string;
  district?: string;
  city?: string;
  postalCode?: string;
}

export interface CustomerRequest {
  code: string;
  name: string;
  trn?: string;
  email?: string;
  phone?: string;
  billingAddress?: string;
  countryCode?: string;
  currencyCode: string;
  paymentTermsDays?: number;
  creditLimit?: number;
  arAccountId: number;
  accountManagerId?: number;
  sourceLeadId?: number;
  isActive?: boolean;
  streetName?: string;
  buildingNumber?: string;
  district?: string;
  city?: string;
  postalCode?: string;
}

export interface CustomerQuery {
  page?: number;
  size?: number;
  search?: string;
  customerType?: CustomerType;
  isActive?: boolean;
}
