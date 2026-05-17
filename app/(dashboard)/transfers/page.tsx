import Link from "next/link";
import { ArrowLeftIcon, BoxesIcon } from "lucide-react";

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
import { TransfersWorkspace } from "./transfers-workspace";

export const dynamic = "force-dynamic";

export default async function TransfersPage() {
  const currentMembership = await getCurrentMembership();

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
          <h1 className="text-2xl font-semibold tracking-normal">
            Stock Transfers
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Dispatch inventory between locations and receive in-transit stock
            into the destination branch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button nativeButton={false} variant="outline" render={<Link href="/" />}>
            <ArrowLeftIcon data-icon="inline-start" />
            Dashboard
          </Button>
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href="/inventory" />}
          >
            <BoxesIcon data-icon="inline-start" />
            Inventory
          </Button>
        </div>
      </div>
      <TransfersWorkspace />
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
        : "Sign in to access stock transfers.";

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
