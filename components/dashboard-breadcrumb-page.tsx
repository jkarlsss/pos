"use client";

import { usePathname } from "next/navigation";

import { BreadcrumbPage } from "@/components/ui/breadcrumb";

const routeLabels = [
  {
    href: "/inventory",
    label: "Inventory",
  },
  {
    href: "/sales",
    label: "Sales",
  },
  {
    href: "/register",
    label: "Register",
  },
] as const;

export function DashboardBreadcrumbPage() {
  const pathname = usePathname();
  const match = routeLabels.find((route) => pathname.startsWith(route.href));

  return <BreadcrumbPage>{match?.label ?? "Operations"}</BreadcrumbPage>;
}
