import type { Metadata } from "next";
import { CategoryManager } from "@/features/menu/components/category-manager";

export const metadata: Metadata = {
  title: "Menu Categories",
};

export default function AdminMenuCategoriesPage() {
  return <CategoryManager />;
}
