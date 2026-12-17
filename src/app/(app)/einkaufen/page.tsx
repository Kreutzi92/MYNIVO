import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { ListsOverview } from "./lists-overview";

export const metadata = { title: "Einkaufen" };

export default function ShoppingPage() {
  return <Suspense fallback={<PageSkeleton header={false} />}><ListsOverview /></Suspense>;
}
