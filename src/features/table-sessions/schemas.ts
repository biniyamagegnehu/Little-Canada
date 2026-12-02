import { z } from "zod";

export const sessionIdParamSchema = z
  .string()
  .trim()
  .min(1, "Session ID is required.");

export const openTableSessionSchema = z.object({
  tableId: z.string().trim().min(1, "Table ID is required."),
});

export const listTableSessionsQuerySchema = z.object({
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  tableId: z.string().trim().min(1).optional(),
  search: z.string().trim().max(40).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type OpenTableSessionInput = z.infer<typeof openTableSessionSchema>;
export type ListTableSessionsQuery = z.infer<
  typeof listTableSessionsQuerySchema
>;
