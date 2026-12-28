import { redirect } from "next/navigation";

export default function LegacyBusinessSettingsRedirectPage() {
  redirect("/admin/settings");
}
