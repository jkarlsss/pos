import Link from "next/link";
import { ArrowLeftIcon, Building2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MembershipRole } from "@/generated/prisma/client";
import {
  getCurrentMembership,
  hasMembershipRole,
} from "@/lib/auth/current-membership";
import { SettingsWorkspace } from "./settings-workspace";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const currentMembership = await getCurrentMembership();

  if (currentMembership.status !== "active") {
    return <MembershipRequired status={currentMembership.status} />;
  }

  if (
    !hasMembershipRole(currentMembership.membership, [
      MembershipRole.OWNER,
      MembershipRole.MANAGER,
    ])
  ) {
    return <SettingsAccessRequired role={currentMembership.membership.role} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="text-sm text-muted-foreground">
            {currentMembership.membership.organization.name}
          </div>
          <h1 className="text-2xl font-semibold tracking-normal">Settings</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Manage organization access, selling locations, stockrooms,
            registers, and staff assignments.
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
            render={<Link href="/reports" />}
          >
            <Building2Icon data-icon="inline-start" />
            Reports
          </Button>
        </div>
      </div>
      <SettingsWorkspace />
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
        : "Sign in to access settings.";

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

function SettingsAccessRequired({ role }: { role: MembershipRole }) {
  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle>Settings Access Required</CardTitle>
        <CardDescription>
          Settings are available to owners and managers.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Badge variant="outline">{role}</Badge>
      </CardContent>
    </Card>
  );
}
