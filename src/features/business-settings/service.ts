import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { CACHE_TAGS } from "@/lib/cache/public-cache";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_OPENING_HOURS,
} from "@/features/business-settings/defaults";
import {
  openingHoursListSchema,
  type UpdateBusinessSettingsInput,
} from "@/features/business-settings/schemas";
import type {
  BusinessOpeningHourDay,
  BusinessSettingsDto,
  PublicBusinessSettingsDto,
} from "@/features/business-settings/types";

const SETTINGS_ID = "default";

function parseOpeningHours(value: unknown): readonly BusinessOpeningHourDay[] {
  const parsed = openingHoursListSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_OPENING_HOURS;
}

function toDto(row: {
  id: string;
  businessName: string;
  tagline: string;
  shortDescription: string;
  aboutIntro: string;
  phoneDisplay: string;
  email: string;
  address: string;
  mapsUrl: string;
  mapsEmbedUrl: string;
  tiktokUrl: string;
  instagramUrl: string;
  facebookUrl: string;
  whatsappNumber: string;
  whatsappMessage: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  isTemporarilyClosed: boolean;
  openingHours: Prisma.JsonValue;
  updatedAt: Date;
}): BusinessSettingsDto {
  return {
    id: row.id,
    businessName: row.businessName,
    tagline: row.tagline,
    shortDescription: row.shortDescription,
    aboutIntro: row.aboutIntro,
    phoneDisplay: row.phoneDisplay,
    email: row.email,
    address: row.address,
    mapsUrl: row.mapsUrl,
    mapsEmbedUrl: row.mapsEmbedUrl,
    tiktokUrl: row.tiktokUrl,
    instagramUrl: row.instagramUrl,
    facebookUrl: row.facebookUrl,
    whatsappNumber: row.whatsappNumber,
    whatsappMessage: row.whatsappMessage,
    logoUrl: row.logoUrl,
    coverImageUrl: row.coverImageUrl,
    isTemporarilyClosed: row.isTemporarilyClosed,
    openingHours: parseOpeningHours(row.openingHours),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toPublicDto(dto: BusinessSettingsDto): PublicBusinessSettingsDto {
  return {
    businessName: dto.businessName,
    tagline: dto.tagline,
    shortDescription: dto.shortDescription,
    aboutIntro: dto.aboutIntro,
    phoneDisplay: dto.phoneDisplay,
    email: dto.email,
    address: dto.address,
    mapsUrl: dto.mapsUrl,
    mapsEmbedUrl: dto.mapsEmbedUrl,
    tiktokUrl: dto.tiktokUrl,
    instagramUrl: dto.instagramUrl,
    facebookUrl: dto.facebookUrl,
    whatsappNumber: dto.whatsappNumber,
    whatsappMessage: dto.whatsappMessage,
    logoUrl: dto.logoUrl,
    coverImageUrl: dto.coverImageUrl,
    isTemporarilyClosed: dto.isTemporarilyClosed,
    openingHours: dto.openingHours,
  };
}

export async function getOrSeedBusinessSettings(
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<BusinessSettingsDto> {
  const existing = await prismaClient.businessSettings.findUnique({
    where: { id: SETTINGS_ID },
  });

  if (existing) {
    return toDto(existing);
  }

  const created = await prismaClient.businessSettings.create({
    data: {
      id: SETTINGS_ID,
      businessName: DEFAULT_BUSINESS_SETTINGS.businessName,
      tagline: DEFAULT_BUSINESS_SETTINGS.tagline,
      shortDescription: DEFAULT_BUSINESS_SETTINGS.shortDescription,
      aboutIntro: DEFAULT_BUSINESS_SETTINGS.aboutIntro,
      phoneDisplay: DEFAULT_BUSINESS_SETTINGS.phoneDisplay,
      email: DEFAULT_BUSINESS_SETTINGS.email,
      address: DEFAULT_BUSINESS_SETTINGS.address,
      mapsUrl: DEFAULT_BUSINESS_SETTINGS.mapsUrl,
      mapsEmbedUrl: DEFAULT_BUSINESS_SETTINGS.mapsEmbedUrl,
      tiktokUrl: DEFAULT_BUSINESS_SETTINGS.tiktokUrl,
      instagramUrl: DEFAULT_BUSINESS_SETTINGS.instagramUrl,
      facebookUrl: DEFAULT_BUSINESS_SETTINGS.facebookUrl,
      whatsappNumber: DEFAULT_BUSINESS_SETTINGS.whatsappNumber,
      whatsappMessage: DEFAULT_BUSINESS_SETTINGS.whatsappMessage,
      logoUrl: DEFAULT_BUSINESS_SETTINGS.logoUrl,
      coverImageUrl: DEFAULT_BUSINESS_SETTINGS.coverImageUrl,
      isTemporarilyClosed: DEFAULT_BUSINESS_SETTINGS.isTemporarilyClosed,
      openingHours:
        DEFAULT_BUSINESS_SETTINGS.openingHours as unknown as Prisma.InputJsonValue,
    },
  });

  return toDto(created);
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

async function getCachedPublicBusinessSettings(): Promise<PublicBusinessSettingsDto> {
  "use cache";
  cacheTag(CACHE_TAGS.PUBLIC_BUSINESS_SETTINGS);
  cacheLife("hours");

  const dto = await getOrSeedBusinessSettings(getPrismaClient());
  return toPublicDto(dto);
}

export async function getPublicBusinessSettings(
  prismaClient?: PrismaClient,
): Promise<PublicBusinessSettingsDto> {
  try {
    if (prismaClient) {
      const dto = await getOrSeedBusinessSettings(prismaClient);
      return toPublicDto(dto);
    }
    try {
      return await getCachedPublicBusinessSettings();
    } catch (cacheError) {
      if (isNextCacheUnavailableError(cacheError)) {
        const dto = await getOrSeedBusinessSettings(getPrismaClient());
        return toPublicDto(dto);
      }
      throw cacheError;
    }
  } catch {
    return DEFAULT_BUSINESS_SETTINGS;
  }
}

export async function updateBusinessSettings(
  input: UpdateBusinessSettingsInput,
  actorUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<BusinessSettingsDto> {
  const current = await getOrSeedBusinessSettings(prismaClient);

  const data: Prisma.BusinessSettingsUpdateInput = {
    ...(input.businessName !== undefined
      ? { businessName: input.businessName }
      : {}),
    ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
    ...(input.shortDescription !== undefined
      ? { shortDescription: input.shortDescription }
      : {}),
    ...(input.aboutIntro !== undefined ? { aboutIntro: input.aboutIntro } : {}),
    ...(input.phoneDisplay !== undefined
      ? { phoneDisplay: input.phoneDisplay }
      : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.mapsUrl !== undefined ? { mapsUrl: input.mapsUrl } : {}),
    ...(input.mapsEmbedUrl !== undefined
      ? { mapsEmbedUrl: input.mapsEmbedUrl }
      : {}),
    ...(input.tiktokUrl !== undefined ? { tiktokUrl: input.tiktokUrl } : {}),
    ...(input.instagramUrl !== undefined
      ? { instagramUrl: input.instagramUrl }
      : {}),
    ...(input.facebookUrl !== undefined
      ? { facebookUrl: input.facebookUrl }
      : {}),
    ...(input.whatsappNumber !== undefined
      ? { whatsappNumber: input.whatsappNumber }
      : {}),
    ...(input.whatsappMessage !== undefined
      ? { whatsappMessage: input.whatsappMessage }
      : {}),
    ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
    ...(input.coverImageUrl !== undefined
      ? { coverImageUrl: input.coverImageUrl }
      : {}),
    ...(input.isTemporarilyClosed !== undefined
      ? { isTemporarilyClosed: input.isTemporarilyClosed }
      : {}),
    ...(input.openingHours !== undefined
      ? {
          openingHours:
            input.openingHours as unknown as Prisma.InputJsonValue,
        }
      : {}),
  };

  const updated = await prismaClient.businessSettings.update({
    where: { id: current.id },
    data,
  });

  await prismaClient.auditLog.create({
    data: {
      userId: actorUserId,
      action: "BUSINESS_SETTINGS_UPDATED",
      entityType: "BusinessSettings",
      entityId: updated.id,
      metadata: {
        updatedFields: Object.keys(input).filter(
          (k) => input[k as keyof UpdateBusinessSettingsInput] !== undefined,
        ),
      },
    },
  });

  return toDto(updated);
}
