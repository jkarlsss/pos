import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";
import { cache } from "react";

import type {
  LocationType,
  MembershipRole,
  PlanCode,
  SubscriptionStatus,
  UserStatus,
} from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

type CurrentMembershipErrorCode =
  | "UNAUTHENTICATED"
  | "NO_APP_USER"
  | "NO_ACTIVE_MEMBERSHIP";

export class CurrentMembershipError extends Error {
  constructor(
    readonly code: CurrentMembershipErrorCode,
    message: string
  ) {
    super(message);
    this.name = "CurrentMembershipError";
  }
}

export type CurrentLocation = {
  id: string;
  name: string;
  code: string;
  type: LocationType;
  isActive: boolean;
};

export type CurrentMembership = {
  id: string;
  role: MembershipRole;
  user: {
    id: string;
    clerkUserId: string;
    name: string;
    email: string;
    image: string | null;
    status: UserStatus;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
    subscription: {
      plan: PlanCode;
      status: SubscriptionStatus;
    } | null;
  };
  locations: CurrentLocation[];
  defaultLocation: CurrentLocation | null;
};

export type CurrentMembershipResult =
  | {
      status: "active";
      clerkUserId: string;
      membership: CurrentMembership;
    }
  | {
      status: "unauthenticated";
      clerkUserId: null;
      membership: null;
    }
  | {
      status: "no_app_user";
      clerkUserId: string;
      membership: null;
    }
  | {
      status: "no_active_membership";
      clerkUserId: string;
      membership: null;
    };

type CurrentMembershipOptions = {
  organizationSlug?: string;
};

type ClerkCurrentUser = Awaited<ReturnType<typeof currentUser>>;

function normalizeEmailAddress(email: string) {
  return email.trim().toLowerCase();
}

function getVerifiedEmailAddress(clerkUser: ClerkCurrentUser) {
  if (!clerkUser) {
    return null;
  }

  const primaryEmailAddress = clerkUser.primaryEmailAddress;

  if (
    primaryEmailAddress?.emailAddress &&
    primaryEmailAddress.verification?.status === "verified"
  ) {
    return normalizeEmailAddress(primaryEmailAddress.emailAddress);
  }

  const verifiedEmailAddress = clerkUser.emailAddresses.find(
    (emailAddress) => emailAddress.verification?.status === "verified"
  );

  return verifiedEmailAddress
    ? normalizeEmailAddress(verifiedEmailAddress.emailAddress)
    : null;
}

const resolveCurrentMembership = cache(
  async (organizationSlug?: string): Promise<CurrentMembershipResult> => {
    const { userId: clerkUserId } = await auth();

    if (!clerkUserId) {
      return {
        status: "unauthenticated",
        clerkUserId: null,
        membership: null,
      };
    }

    const prisma = getPrisma();
    let appUser = await prisma.user.findUnique({
      where: { clerkUserId },
      select: { id: true },
    });

    if (!appUser) {
      const clerkUser = await currentUser();
      const email = getVerifiedEmailAddress(clerkUser);

      if (email) {
        const pendingAppUser = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            clerkUserId: true,
          },
        });

        if (pendingAppUser?.clerkUserId === clerkUserId) {
          appUser = { id: pendingAppUser.id };
        } else if (pendingAppUser?.clerkUserId.startsWith("pending:")) {
          appUser = await prisma.user.update({
            where: { id: pendingAppUser.id },
            data: { clerkUserId },
            select: { id: true },
          });
        }
      }
    }

    if (!appUser) {
      return {
        status: "no_app_user",
        clerkUserId,
        membership: null,
      };
    }

    const membership = await prisma.membership.findFirst({
      where: {
        userId: appUser.id,
        isActive: true,
        organization: organizationSlug ? { slug: organizationSlug } : undefined,
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        role: true,
        user: {
          select: {
            id: true,
            clerkUserId: true,
            name: true,
            email: true,
            image: true,
            status: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            subscription: {
              select: {
                plan: true,
                status: true,
              },
            },
          },
        },
        locationAccess: {
          where: {
            location: {
              isActive: true,
            },
          },
          select: {
            location: {
              select: {
                id: true,
                name: true,
                code: true,
                type: true,
                isActive: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    if (!membership) {
      return {
        status: "no_active_membership",
        clerkUserId,
        membership: null,
      };
    }

    const locations = membership.locationAccess.map(({ location }) => location);

    return {
      status: "active",
      clerkUserId,
      membership: {
        id: membership.id,
        role: membership.role,
        user: membership.user,
        organization: membership.organization,
        locations,
        defaultLocation:
          locations.find((location) => location.type === "SELLING") ??
          locations[0] ??
          null,
      },
    };
  }
);

export function getCurrentMembership(options: CurrentMembershipOptions = {}) {
  return resolveCurrentMembership(options.organizationSlug);
}

const resolveRequiredCurrentMembership = cache(async (organizationSlug?: string) => {
  const result = await resolveCurrentMembership(organizationSlug);

  if (result.status === "active") {
    return result.membership;
  }

  if (result.status === "unauthenticated") {
    throw new CurrentMembershipError(
      "UNAUTHENTICATED",
      "Sign in before accessing the POS."
    );
  }

  if (result.status === "no_app_user") {
    throw new CurrentMembershipError(
      "NO_APP_USER",
      "This Clerk user has not been linked to a POS staff member."
    );
  }

  throw new CurrentMembershipError(
    "NO_ACTIVE_MEMBERSHIP",
    "This staff member does not have an active organization membership."
  );
});

export function requireCurrentMembership(
  options: CurrentMembershipOptions = {}
) {
  return resolveRequiredCurrentMembership(options.organizationSlug);
}

export function hasMembershipRole(
  membership: CurrentMembership,
  roles: MembershipRole[]
) {
  return roles.includes(membership.role);
}
