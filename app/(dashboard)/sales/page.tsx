import Link from "next/link";
import { ArrowLeftIcon, ShoppingCartIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentMembership } from "@/lib/auth/current-membership";
import { SalesWorkspace } from "./sales-workspace";

export const dynamic = "force-dynamic";

type SalesPageProps = {
  searchParams: Promise<{
    location?: string;
    receipt?: string;
  }>;
};

export default async function SalesPage({ searchParams }: SalesPageProps) {
  const [currentMembership, query] = await Promise.all([
    getCurrentMembership(),
    searchParams,
  ]);

  if (currentMembership.status !== "active") {
    return <MembershipRequired status={currentMembership.status} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="text-sm text-muted-foreground">
            {currentMembership.membership.organization.name}
          </div>
          <h1 className="text-2xl font-semibold tracking-normal">Sales</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Review completed receipts, payment records, line items, and cashier
            activity by selling location.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button nativeButton={false} variant="outline" render={<Link href="/" />}>
            <ArrowLeftIcon data-icon="inline-start" />
            Dashboard
          </Button>
          <Button nativeButton={false} render={<Link href="/register" />}>
            <ShoppingCartIcon data-icon="inline-start" />
            New Sale
          </Button>
        </div>
      </div>
      <SalesWorkspace
        initialLocationId={query.location ?? ""}
        initialReceiptId={query.receipt ?? ""}
      />
    </div>
  );
}

function MembershipRequired({
  status,
}: {
  status: "unauthenticated" | "no_app_user" | "no_active_membership";
}) {
  const detail =
    status === "no_app_user"
      ? "Your sign-in is valid, but this Clerk user is not linked to a POS staff member."
      : status === "no_active_membership"
        ? "Your staff profile does not have an active organization membership."
        : "Sign in to access sales history.";

  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Membership Required</CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
      <CardContent>
        <Badge variant="outline">{status}</Badge>
      </CardContent>
    </Card>
  );
}
