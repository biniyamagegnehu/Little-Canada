"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchAdminBusinessSettings,
  updateAdminBusinessSettings,
} from "@/features/business-settings/settings-client";
import type {
  BusinessOpeningHourDay,
  BusinessSettingsDto,
} from "@/features/business-settings/types";

interface FormState {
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
  logoUrl: string;
  coverImageUrl: string;
  isTemporarilyClosed: boolean;
  openingHours: BusinessOpeningHourDay[];
}

function dtoToForm(dto: BusinessSettingsDto): FormState {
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
    logoUrl: dto.logoUrl ?? "",
    coverImageUrl: dto.coverImageUrl ?? "",
    isTemporarilyClosed: dto.isTemporarilyClosed,
    openingHours: dto.openingHours.map((d) => ({ ...d })),
  };
}

export function BusinessSettingsManager() {
  const [form, setForm] = useState<FormState | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const isDirty = form !== null && JSON.stringify(form) !== savedSnapshot;

  const reload = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setFeedback(null);
    setSaveError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetchAdminBusinessSettings();
      if (cancelled) return;
      if (!res.ok) {
        setLoadError(res.message);
        setIsLoading(false);
        return;
      }
      const next = dtoToForm(res.data.settings);
      setForm(next);
      setSavedSnapshot(JSON.stringify(next));
      setUpdatedAt(res.data.settings.updatedAt);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setFeedback(null);
    setSaveError(null);
  }

  function updateHourDay(
    index: number,
    patch: Partial<BusinessOpeningHourDay>,
  ) {
    setForm((prev) => {
      if (!prev) return prev;
      const nextHours = prev.openingHours.map((day, idx) =>
        idx === index ? { ...day, ...patch } : day,
      );
      return { ...prev, openingHours: nextHours };
    });
    setFeedback(null);
    setSaveError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || isSaving) return;
    setSaveError(null);
    setFeedback(null);
    setIsSaving(true);

    try {
      const res = await updateAdminBusinessSettings({
        businessName: form.businessName,
        tagline: form.tagline,
        shortDescription: form.shortDescription,
        aboutIntro: form.aboutIntro,
        phoneDisplay: form.phoneDisplay,
        email: form.email,
        address: form.address,
        mapsUrl: form.mapsUrl,
        mapsEmbedUrl: form.mapsEmbedUrl,
        tiktokUrl: form.tiktokUrl,
        instagramUrl: form.instagramUrl,
        facebookUrl: form.facebookUrl,
        whatsappNumber: form.whatsappNumber,
        whatsappMessage: form.whatsappMessage,
        logoUrl: form.logoUrl.trim() ? form.logoUrl.trim() : null,
        coverImageUrl: form.coverImageUrl.trim()
          ? form.coverImageUrl.trim()
          : null,
        isTemporarilyClosed: form.isTemporarilyClosed,
        openingHours: form.openingHours,
      });
      if (!res.ok) {
        setSaveError(res.message);
        return;
      }
      const next = dtoToForm(res.data.settings);
      setForm(next);
      setSavedSnapshot(JSON.stringify(next));
      setUpdatedAt(res.data.settings.updatedAt);
      setFeedback(
        "Business settings saved. Public pages have been revalidated.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Business Settings"
        description="Manage Little Canada's public business info, location, weekly opening hours, social links, and operating status."
        actions={
          <div className="flex items-center gap-2">
            {isDirty ? (
              <Badge variant="warning">Unsaved changes</Badge>
            ) : updatedAt ? (
              <span className="hidden text-xs text-lc-text-secondary sm:inline">
                Saved
              </span>
            ) : null}
            <Button type="button" variant="secondary" size="sm" onClick={reload} disabled={isLoading || isSaving}>
              Reload
            </Button>
          </div>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-4 py-3 text-sm font-medium text-lc-success"
        >
          {feedback}
        </div>
      ) : null}

      {saveError ? (
        <div
          role="alert"
          className="rounded-xl border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm font-medium text-lc-danger"
        >
          {saveError}
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg p-4 text-sm font-medium text-lc-danger"
        >
          <span>{loadError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : null}

      {isLoading || !form ? (
        <div aria-label="Loading business settings..." className="space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* A. General Information */}
          <Card>
            <CardHeader>
              <CardTitle>General Information</CardTitle>
              <CardDescription>
                Core details displayed in the footer, Visit Us section, and Contact page.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bs-name">Restaurant Name</Label>
                <Input
                  id="bs-name"
                  value={form.businessName}
                  onChange={(e) => updateField("businessName", e.target.value)}
                  required
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-tagline">Tagline</Label>
                <Input
                  id="bs-tagline"
                  value={form.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-phone">Phone Number</Label>
                <Input
                  id="bs-phone"
                  value={form.phoneDisplay}
                  onChange={(e) => updateField("phoneDisplay", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-email">Business Email (optional)</Label>
                <Input
                  id="bs-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="hello@example.com"
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bs-short-desc">Short Description</Label>
                <Textarea
                  id="bs-short-desc"
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => updateField("shortDescription", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bs-about">About / Introduction</Label>
                <Textarea
                  id="bs-about"
                  rows={3}
                  value={form.aboutIntro}
                  onChange={(e) => updateField("aboutIntro", e.target.value)}
                  disabled={isSaving}
                />
              </div>
            </CardContent>
          </Card>

          {/* B. Location Information */}
          <Card>
            <CardHeader>
              <CardTitle>Location Information</CardTitle>
              <CardDescription>
                Address and Google Maps links used for directions and the homepage map.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="bs-address">Business Address</Label>
                <Input
                  id="bs-address"
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-maps-url">Google Maps Directions URL</Label>
                <Input
                  id="bs-maps-url"
                  type="url"
                  value={form.mapsUrl}
                  onChange={(e) => updateField("mapsUrl", e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-maps-embed">Google Maps Embed URL (optional)</Label>
                <Input
                  id="bs-maps-embed"
                  type="url"
                  value={form.mapsEmbedUrl}
                  onChange={(e) => updateField("mapsEmbedUrl", e.target.value)}
                  placeholder="https://maps.google.com/maps?q=...&output=embed"
                  disabled={isSaving}
                />
              </div>
            </CardContent>
          </Card>

          {/* C. Opening Hours */}
          <Card>
            <CardHeader>
              <CardTitle>Opening Hours</CardTitle>
              <CardDescription>
                Configure each day independently. Closed days appear clearly on public pages.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {form.openingHours.map((entry, idx) => (
                <div
                  key={entry.dayLabel}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-lc-border bg-lc-surface-muted/50 p-3 sm:grid-cols-[120px_110px_1fr_1fr]"
                >
                  <span className="text-sm font-semibold text-lc-text">
                    {entry.dayLabel}
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-lc-text">
                    <input
                      type="checkbox"
                      checked={entry.isClosed}
                      onChange={(e) =>
                        updateHourDay(idx, { isClosed: e.target.checked })
                      }
                      disabled={isSaving}
                      className="h-4 w-4 accent-lc-primary"
                    />
                    Closed
                  </label>
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor={`open-${entry.dayLabel}`}
                      className="w-12 text-xs text-lc-text-secondary"
                    >
                      Open
                    </Label>
                    <Input
                      id={`open-${entry.dayLabel}`}
                      type="time"
                      value={entry.openTime}
                      onChange={(e) =>
                        updateHourDay(idx, { openTime: e.target.value })
                      }
                      disabled={isSaving || entry.isClosed}
                      className="h-9"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor={`close-${entry.dayLabel}`}
                      className="w-12 text-xs text-lc-text-secondary"
                    >
                      Close
                    </Label>
                    <Input
                      id={`close-${entry.dayLabel}`}
                      type="time"
                      value={entry.closeTime}
                      onChange={(e) =>
                        updateHourDay(idx, { closeTime: e.target.value })
                      }
                      disabled={isSaving || entry.isClosed}
                      className="h-9"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* D. Social Media */}
          <Card>
            <CardHeader>
              <CardTitle>Social Media &amp; Messaging</CardTitle>
              <CardDescription>
                Leave optional platforms blank if not currently used.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bs-tiktok">TikTok URL</Label>
                <Input
                  id="bs-tiktok"
                  type="url"
                  value={form.tiktokUrl}
                  onChange={(e) => updateField("tiktokUrl", e.target.value)}
                  placeholder="https://www.tiktok.com/@..."
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-instagram">Instagram URL (optional)</Label>
                <Input
                  id="bs-instagram"
                  type="url"
                  value={form.instagramUrl}
                  onChange={(e) => updateField("instagramUrl", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-facebook">Facebook URL (optional)</Label>
                <Input
                  id="bs-facebook"
                  type="url"
                  value={form.facebookUrl}
                  onChange={(e) => updateField("facebookUrl", e.target.value)}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-whatsapp">WhatsApp Number (digits, optional)</Label>
                <Input
                  id="bs-whatsapp"
                  value={form.whatsappNumber}
                  onChange={(e) => updateField("whatsappNumber", e.target.value)}
                  placeholder="e.g. 251988984865"
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bs-wa-msg">WhatsApp Default Message</Label>
                <Input
                  id="bs-wa-msg"
                  value={form.whatsappMessage}
                  onChange={(e) => updateField("whatsappMessage", e.target.value)}
                  disabled={isSaving}
                />
              </div>
            </CardContent>
          </Card>

          {/* E. Branding References */}
          <Card>
            <CardHeader>
              <CardTitle>Branding Asset References</CardTitle>
              <CardDescription>
                Optional relative paths (e.g. /images/brand/...) or HTTPS image URLs. Direct logo/cover file upload is not configured separately.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bs-logo">Logo URL / Path (optional)</Label>
                <Input
                  id="bs-logo"
                  value={form.logoUrl}
                  onChange={(e) => updateField("logoUrl", e.target.value)}
                  placeholder="/images/brand/..."
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bs-cover">Cover Image URL / Path (optional)</Label>
                <Input
                  id="bs-cover"
                  value={form.coverImageUrl}
                  onChange={(e) => updateField("coverImageUrl", e.target.value)}
                  placeholder="/images/brand/..."
                  disabled={isSaving}
                />
              </div>
            </CardContent>
          </Card>

          {/* F. Operating Status */}
          <Card>
            <CardHeader>
              <CardTitle>Operating Status</CardTitle>
              <CardDescription>
                Temporarily mark the café as closed on public pages without changing weekly hours or disabling QR ordering history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex items-center gap-3 text-sm font-medium text-lc-text">
                <input
                  type="checkbox"
                  checked={form.isTemporarilyClosed}
                  onChange={(e) =>
                    updateField("isTemporarilyClosed", e.target.checked)
                  }
                  disabled={isSaving}
                  className="h-4 w-4 accent-lc-primary"
                />
                <span>
                  Temporarily closed for business (displays notice on public Visit Us &amp; Contact sections)
                </span>
              </label>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3 pb-4">
            <Button
              type="submit"
              variant="primary"
              className="h-11 px-8"
              disabled={isSaving || !isDirty}
              isLoading={isSaving}
            >
              {isSaving ? "Saving..." : "Save Business Settings"}
            </Button>
          </div>
        </form>
      )}
    </PageContainer>
  );
}
