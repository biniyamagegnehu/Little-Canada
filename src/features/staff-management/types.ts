export type ManageableStaffRole = "STAFF" | "KITCHEN";

export interface AdminStaffMemberDto {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: ManageableStaffRole;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminStaffStatsDto {
  readonly total: number;
  readonly active: number;
  readonly inactive: number;
  readonly staffCount: number;
  readonly kitchenCount: number;
}

export interface StaffPaginationMeta {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface AdminStaffListResponse {
  readonly items: AdminStaffMemberDto[];
  readonly stats: AdminStaffStatsDto;
  readonly pagination: StaffPaginationMeta;
}
