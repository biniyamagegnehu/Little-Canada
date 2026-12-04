export interface AdminTableDto {
  id: string;
  tableNumber: string;
  qrToken: string;
  qrUrl: string;
  isActive: boolean;
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TablePaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedTablesResult {
  items: AdminTableDto[];
  pagination: TablePaginationMeta;
}

export type PublicTableVerificationStatus =
  | "AVAILABLE"
  | "NO_OPEN_SESSION"
  | "INACTIVE";

export interface PublicTableVerificationDto {
  tableNumber: string;
  isActive: boolean;
  hasOpenSession: boolean;
  canOrder: boolean;
  canProceed: boolean;
  status: PublicTableVerificationStatus;
  message: string;
}
