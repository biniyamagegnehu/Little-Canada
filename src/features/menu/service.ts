import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { CACHE_TAGS } from "@/lib/cache/public-cache";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import {
  cleanupUnreferencedProductImage,
  type ProductImageCleanupOptions,
} from "@/features/menu/product-image-cleanup";
import type {
  CreateCategoryInput,
  CreateProductInput,
  ListCategoriesQuery,
  ListProductsQuery,
  UpdateCategoryInput,
  UpdateProductInput,
} from "@/features/menu/schemas";
import type {
  AdminCategoryDto,
  AdminProductDto,
  PaginatedResult,
  PublicMenuDto,
} from "@/features/menu/types";

function mapCategory(row: {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { products: number };
}): AdminCategoryDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    productCount: row._count.products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapProduct(row: {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: Prisma.Decimal;
  imageUrl: string | null;
  isActive: boolean;
  isAvailable: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  category: { name: string };
}): AdminProductDto {
  return {
    id: row.id,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    name: row.name,
    description: row.description,
    price: row.price.toFixed(2),
    imageUrl: row.imageUrl,
    isActive: row.isActive,
    isAvailable: row.isAvailable,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

// =============================================================================
// Category Management (Admin)
// =============================================================================

export async function listAdminCategories(
  query: ListCategoriesQuery,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PaginatedResult<AdminCategoryDto>> {
  const where: Prisma.CategoryWhereInput = {
    ...(query.search
      ? { name: { contains: query.search, mode: "insensitive" } }
      : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prismaClient.category.count({ where }),
    prismaClient.category.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    }),
  ]);

  return {
    items: rows.map(mapCategory),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getAdminCategoryById(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminCategoryDto> {
  const row = await prismaClient.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });

  if (!row) {
    throw new AppError("Category not found.", "NOT_FOUND", 404);
  }

  return mapCategory(row);
}

export async function createCategory(
  input: CreateCategoryInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminCategoryDto> {
  const duplicate = await prismaClient.category.findFirst({
    where: { name: { equals: input.name, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    throw new AppError(
      "A category with this name already exists.",
      "CONFLICT",
      409,
    );
  }

  try {
    const created = await prismaClient.category.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      include: { _count: { select: { products: true } } },
    });
    return mapCategory(created);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "A category with this name already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminCategoryDto> {
  try {
    return await prismaClient.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) {
        throw new AppError("Category not found.", "NOT_FOUND", 404);
      }

      if (input.name !== undefined) {
        const duplicate = await tx.category.findFirst({
          where: {
            id: { not: id },
            name: { equals: input.name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(
            "A category with this name already exists.",
            "CONFLICT",
            409,
          );
        }
      }

      const updated = await tx.category.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: { _count: { select: { products: true } } },
      });

      return mapCategory(updated);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "A category with this name already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function deleteCategory(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<{ id: string; deleted: true }> {
  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.category.findUnique({
      where: { id },
      select: { id: true, _count: { select: { products: true } } },
    });

    if (!existing) {
      throw new AppError("Category not found.", "NOT_FOUND", 404);
    }

    if (existing._count.products > 0) {
      throw new AppError(
        "Cannot delete category while products belong to it.",
        "CONFLICT",
        409,
      );
    }

    await tx.category.delete({ where: { id } });
    return { id, deleted: true };
  });
}

// =============================================================================
// Product Management (Admin)
// =============================================================================

export async function listAdminProducts(
  query: ListProductsQuery,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PaginatedResult<AdminProductDto>> {
  const where: Prisma.ProductWhereInput = {
    ...(query.search
      ? { name: { contains: query.search, mode: "insensitive" } }
      : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.isAvailable !== undefined
      ? { isAvailable: query.isAvailable }
      : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prismaClient.product.count({ where }),
    prismaClient.product.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [
        { category: { sortOrder: "asc" } },
        { sortOrder: "asc" },
        { name: "asc" },
      ],
      include: { category: { select: { name: true } } },
    }),
  ]);

  return {
    items: rows.map(mapProduct),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getAdminProductById(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminProductDto> {
  const row = await prismaClient.product.findUnique({
    where: { id },
    include: { category: { select: { name: true } } },
  });

  if (!row) {
    throw new AppError("Product not found.", "NOT_FOUND", 404);
  }

  return mapProduct(row);
}

export async function createProduct(
  input: CreateProductInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminProductDto> {
  return prismaClient.$transaction(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new AppError("Target category not found.", "NOT_FOUND", 404);
    }

    const created = await tx.product.create({
      data: {
        categoryId: input.categoryId,
        name: input.name,
        description: input.description ?? null,
        price: input.price,
        imageUrl: input.imageUrl ?? null,
        isActive: input.isActive,
        isAvailable: input.isAvailable,
        sortOrder: input.sortOrder,
      },
      include: { category: { select: { name: true } } },
    });

    return mapProduct(created);
  });
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput,
  prismaClient: PrismaClient = getPrismaClient(),
  cleanupOptions?: Omit<ProductImageCleanupOptions, "prismaClient">,
): Promise<AdminProductDto> {
  const { dto, previousImageUrl } = await prismaClient.$transaction(
    async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id },
        select: { id: true, imageUrl: true },
      });
      if (!existing) {
        throw new AppError("Product not found.", "NOT_FOUND", 404);
      }

      if (input.categoryId !== undefined) {
        const category = await tx.category.findUnique({
          where: { id: input.categoryId },
          select: { id: true },
        });
        if (!category) {
          throw new AppError("Target category not found.", "NOT_FOUND", 404);
        }
      }

      const updated = await tx.product.update({
        where: { id },
        data: {
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.isAvailable !== undefined
            ? { isAvailable: input.isAvailable }
            : {}),
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
        },
        include: { category: { select: { name: true } } },
      });

      return { dto: mapProduct(updated), previousImageUrl: existing.imageUrl };
    },
  );

  // Clean up old local image only AFTER the DB transaction commits and URL changed
  if (
    input.imageUrl !== undefined &&
    previousImageUrl &&
    previousImageUrl !== dto.imageUrl
  ) {
    await cleanupUnreferencedProductImage(previousImageUrl, {
      ...cleanupOptions,
      prismaClient,
    });
  }

  return dto;
}

export async function deleteProduct(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
  cleanupOptions?: Omit<ProductImageCleanupOptions, "prismaClient">,
): Promise<{ id: string; deleted: true }> {
  const { previousImageUrl } = await prismaClient.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({
      where: { id },
      select: {
        id: true,
        imageUrl: true,
        _count: { select: { orderItems: true } },
      },
    });

    if (!existing) {
      throw new AppError("Product not found.", "NOT_FOUND", 404);
    }

    if (existing._count.orderItems > 0) {
      throw new AppError(
        "Cannot delete product referenced by historical orders. Deactivate or mark unavailable instead.",
        "CONFLICT",
        409,
      );
    }

    await tx.product.delete({ where: { id } });
    return { previousImageUrl: existing.imageUrl };
  });

  if (previousImageUrl) {
    await cleanupUnreferencedProductImage(previousImageUrl, {
      ...cleanupOptions,
      prismaClient,
    });
  }

  return { id, deleted: true };
}

// =============================================================================
// Public Menu (Customer-Facing)
// =============================================================================

async function fetchPublicMenuFromDb(
  prismaClient: PrismaClient,
): Promise<PublicMenuDto> {
  const categories = await prismaClient.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      sortOrder: true,
      products: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          imageUrl: true,
          isAvailable: true,
          sortOrder: true,
        },
      },
    },
  });

  return {
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      sortOrder: category.sortOrder,
      products: category.products.map((product) => ({
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price.toFixed(2),
        imageUrl: product.imageUrl,
        isAvailable: product.isAvailable,
        sortOrder: product.sortOrder,
      })),
    })),
  };
}

function isNextCacheUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("cacheTag()") ||
    error.message.includes("cacheLife()") ||
    error.message.includes("static generation store") ||
    error.message.includes("workUnitAsyncStorage")
  );
}

async function getCachedPublicMenu(): Promise<PublicMenuDto> {
  "use cache";
  cacheTag(CACHE_TAGS.PUBLIC_MENU);
  cacheLife("minutes");

  return fetchPublicMenuFromDb(getPrismaClient());
}

export async function getPublicMenu(
  prismaClient?: PrismaClient,
): Promise<PublicMenuDto> {
  if (prismaClient) {
    return fetchPublicMenuFromDb(prismaClient);
  }
  try {
    return await getCachedPublicMenu();
  } catch (error) {
    if (isNextCacheUnavailableError(error)) {
      return fetchPublicMenuFromDb(getPrismaClient());
    }
    throw error;
  }
}
