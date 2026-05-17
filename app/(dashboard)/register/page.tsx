import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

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
import { RegisterSaleWorkspace } from "./register-sale-workspace";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const currentMembership = await getCurrentMembership();

  if (currentMembership.status !== "active") {
    return <MembershipRequired status={currentMembership.status} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="text-sm text-muted-foreground">
            {currentMembership.membership.organization.name}
          </div>
          <h1 className="text-2xl font-semibold tracking-normal">Register</h1>
        </div>
        <Button nativeButton={false} variant="outline" render={<Link href="/" />}>
          <ArrowLeftIcon data-icon="inline-start" />
          Dashboard
        </Button>
      </div>
      <RegisterSaleWorkspace />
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
        : "Sign in to access the POS register.";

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
