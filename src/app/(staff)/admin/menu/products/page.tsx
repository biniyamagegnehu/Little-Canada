import type { Metadata } from "next";
import { ProductManager } from "@/features/menu/components/product-manager";

export const metadata: Metadata = {
  title: "Menu Products",
};

export default function AdminMenuProductsPage() {
  return <ProductManager />;
}
