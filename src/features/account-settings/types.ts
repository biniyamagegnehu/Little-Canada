import type { UserRole } from "@/generated/prisma/enums";

export interface AccountProfileDto {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
  readonly createdAt: string;
}
