import "server-only";

import {
  LocationType,
  MembershipRole,
  RegisterSessionStatus,
  type MembershipRole as MembershipRoleValue,
  type LocationType as LocationTypeValue,
  type SubscriptionStatus,
  type UserStatus,
} from "@/generated/prisma/client";
import type { CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type SettingsErrorCode =
  | "BAD_REQUEST"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT";

export class SettingsError extends Error {
  constructor(
    readonly code: SettingsErrorCode,
    message: string
  ) {
    super(message);
    this.name = "SettingsError";
  }
}

export type SettingsMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "locations" | "registers" | "staff" | "plan";
  tone: string;
};

export type SettingsRegister = {
  id: string;
  locationId: string;
  locationName: string;
  name: string;
  code: string;
  isActive: boolean;
  openSessionCount: number;
  createdAt: string;
};

export type SettingsLocation = {
  id: string;
  name: string;
  code: string;
  type: LocationTypeValue;
  typeLabel: string;
  address: string;
  isActive: boolean;
  registerCount: number;
  activeRegisterCount: number;
  staffAccessCount: number;
  inventoryItemCount: number;
  createdAt: string;
  registers: SettingsRegister[];
};

export type SettingsStaffMember = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: MembershipRoleValue;
  roleLabel: string;
  status: UserStatus;
  isActive: boolean;
  locationAccess: {
    id: string;
    name: string;
    code: string;
    type: LocationTypeValue;
  }[];
  createdAt: string;
};

export type SettingsWorkspaceData = {
  role: MembershipRoleValue;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  subscription: {
    plan: string;
    status: SubscriptionStatus;
    currentPeriodEndsAt: string;
  };
  summaryLine: string;
  canManageStaff: boolean;
  metrics: SettingsMetric[];
  locations: SettingsLocation[];
  registers: SettingsRegister[];
  staff: SettingsStaffMember[];
  roleOptions: {
    value: MembershipRoleValue;
    label: string;
  }[];
  locationTypeOptions: {
    value: LocationTypeValue;
    label: string;
  }[];
};

export type CreateLocationInput = {
  name: string;
  code: string;
  type: LocationTypeValue;
  address?: string | null;
};

export type CreateRegisterInput = {
  locationId: string;
  name: string;
  code: string;
};

export type InviteStaffInput = {
  name: string;
  email: string;
  role: MembershipRoleValue;
  locationIds: string[];
};

const wholeNumberFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

const roleOptions = [
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
  MembershipRole.STOCK_CLERK,
].map((role) => ({
  value: role,
  label: formatLabel(role),
}));

const locationTypeOptions = [LocationType.SELLING, LocationType.STOCK_ONLY].map(
  (type) => ({
    value: type,
    label: formatLabel(type),
  })
);

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function normalizeCode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "-");
}

function normalizeNullableText(value: string | null | undefined) {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function assertCanManageStaff(membership: CurrentMembership) {
  if (membership.role !== MembershipRole.OWNER) {
    throw new SettingsError("FORBIDDEN", "Only owners can manage staff access.");
  }
}

export async function getSettingsWorkspaceData(
  membership: CurrentMembership
): Promise<SettingsWorkspaceData> {
  const prisma = getPrisma();

  const [organization, locations, registers, staff] = await Promise.all([
    prisma.organization.findUnique({
      where: {
        id: membership.organization.id,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        subscription: {
          select: {
            plan: true,
            status: true,
            currentPeriodEndsAt: true,
          },
        },
      },
    }),
    prisma.location.findMany({
      where: {
        organizationId: membership.organization.id,
      },
      select: {
        id: true,
        name: true,
        code: true,
        type: true,
        address: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            membershipLocations: true,
            inventoryItems: true,
            registers: true,
          },
        },
        registers: {
          select: {
            id: true,
            name: true,
            code: true,
            isActive: true,
            createdAt: true,
            _count: {
              select: {
                sessions: {
                  where: {
                    status: RegisterSessionStatus.OPEN,
                  },
                },
              },
            },
          },
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
        },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.register.findMany({
      where: {
        organizationId: membership.organization.id,
      },
      select: {
        id: true,
        locationId: true,
        name: true,
        code: true,
        isActive: true,
        createdAt: true,
        location: {
          select: {
            name: true,
          },
        },
        _count: {
          select: {
            sessions: {
              where: {
                status: RegisterSessionStatus.OPEN,
              },
            },
          },
        },
      },
      orderBy: [
        { location: { name: "asc" } },
        { isActive: "desc" },
        { name: "asc" },
      ],
    }),
    prisma.membership.findMany({
      where: {
        organizationId: membership.organization.id,
      },
      select: {
        id: true,
        role: true,
        isActive: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        locationAccess: {
          select: {
            location: {
              select: {
                id: true,
                name: true,
                code: true,
                type: true,
              },
            },
          },
          orderBy: {
            location: {
              name: "asc",
            },
          },
        },
      },
      orderBy: [
        { isActive: "desc" },
        { role: "asc" },
        { user: { name: "asc" } },
      ],
    }),
  ]);

  if (!organization) {
    throw new SettingsError("NOT_FOUND", "Organization settings were not found.");
  }

  const flattenedRegisters = registers.map((register) => ({
    id: register.id,
    locationId: register.locationId,
    locationName: register.location.name,
    name: register.name,
    code: register.code,
    isActive: register.isActive,
    openSessionCount: register._count.sessions,
    createdAt: dateFormatter.format(register.createdAt),
  }));
  const activeLocations = locations.filter((location) => location.isActive);
  const activeRegisters = flattenedRegisters.filter((register) => register.isActive);
  const activeStaff = staff.filter(
    (staffMember) => staffMember.isActive && staffMember.user.status === "ACTIVE"
  );
  const sellingLocations = locations.filter(
    (location) => location.type === LocationType.SELLING
  );
  const openRegisterSessions = flattenedRegisters.reduce(
    (sum, register) => sum + register.openSessionCount,
    0
  );
  const ownerAndManagerCount = staff.filter(
    (staffMember) =>
      staffMember.role === MembershipRole.OWNER ||
      staffMember.role === MembershipRole.MANAGER
  ).length;

  return {
    role: membership.role,
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
    },
    subscription: {
      plan: formatLabel(organization.subscription?.plan ?? "STARTER"),
      status: organization.subscription?.status ?? "TRIALING",
      currentPeriodEndsAt: organization.subscription?.currentPeriodEndsAt
        ? dateFormatter.format(organization.subscription.currentPeriodEndsAt)
        : "Not scheduled",
    },
    summaryLine: `${activeLocations.length} active locations, ${activeRegisters.length} active registers, ${activeStaff.length} active staff members.`,
    canManageStaff: membership.role === MembershipRole.OWNER,
    metrics: [
      {
        label: "Locations",
        value: wholeNumberFormatter.format(activeLocations.length),
        detail: `${sellingLocations.length} selling locations`,
        icon: "locations",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Registers",
        value: wholeNumberFormatter.format(activeRegisters.length),
        detail: `${openRegisterSessions} open sessions`,
        icon: "registers",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Staff",
        value: wholeNumberFormatter.format(activeStaff.length),
        detail: `${ownerAndManagerCount} managers and owners`,
        icon: "staff",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Plan",
        value: formatLabel(organization.subscription?.plan ?? "STARTER"),
        detail: formatLabel(organization.subscription?.status ?? "TRIALING"),
        icon: "plan",
        tone: "bg-chart-4/10 text-chart-4",
      },
    ],
    locations: locations.map((location) => ({
      id: location.id,
      name: location.name,
      code: location.code,
      type: location.type,
      typeLabel: formatLabel(location.type),
      address: location.address ?? "No address saved",
      isActive: location.isActive,
      registerCount: location._count.registers,
      activeRegisterCount: location.registers.filter((register) => register.isActive)
        .length,
      staffAccessCount: location._count.membershipLocations,
      inventoryItemCount: location._count.inventoryItems,
      createdAt: dateFormatter.format(location.createdAt),
      registers: location.registers.map((register) => ({
        id: register.id,
        locationId: location.id,
        locationName: location.name,
        name: register.name,
        code: register.code,
        isActive: register.isActive,
        openSessionCount: register._count.sessions,
        createdAt: dateFormatter.format(register.createdAt),
      })),
    })),
    registers: flattenedRegisters,
    staff: staff.map((staffMember) => ({
      membershipId: staffMember.id,
      userId: staffMember.user.id,
      name: staffMember.user.name,
      email: staffMember.user.email,
      role: staffMember.role,
      roleLabel: formatLabel(staffMember.role),
      status: staffMember.user.status,
      isActive: staffMember.isActive,
      locationAccess: staffMember.locationAccess.map(({ location }) => location),
      createdAt: dateFormatter.format(staffMember.createdAt),
    })),
    roleOptions,
    locationTypeOptions,
  };
}

export async function createLocation(
  membership: CurrentMembership,
  input: CreateLocationInput
) {
  const name = input.name.trim();
  const code = normalizeCode(input.code);
  const address = normalizeNullableText(input.address);

  if (name.length < 2) {
    throw new SettingsError("BAD_REQUEST", "Location name is too short.");
  }

  if (code.length < 2) {
    throw new SettingsError("BAD_REQUEST", "Location code is too short.");
  }

  const prisma = getPrisma();
  const existingLocation = await prisma.location.findUnique({
    where: {
      organizationId_code: {
        organizationId: membership.organization.id,
        code,
      },
    },
    select: {
      name: true,
    },
  });

  if (existingLocation) {
    throw new SettingsError(
      "CONFLICT",
      `${existingLocation.name} already uses location code ${code}.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const location = await tx.location.create({
      data: {
        organizationId: membership.organization.id,
        name,
        code,
        type: input.type,
        address,
      },
      select: {
        id: true,
        name: true,
        code: true,
        type: true,
      },
    });

    await tx.membershipLocation.create({
      data: {
        membershipId: membership.id,
        locationId: location.id,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: membership.organization.id,
        userId: membership.user.id,
        action: "CREATE",
        entity: "Location",
        entityId: location.id,
        description: `Created ${location.name} location.`,
        metadata: {
          code: location.code,
          type: location.type,
        },
      },
    });

    return location;
  });
}

export async function createRegister(
  membership: CurrentMembership,
  input: CreateRegisterInput
) {
  const name = input.name.trim();
  const code = normalizeCode(input.code);

  if (name.length < 2) {
    throw new SettingsError("BAD_REQUEST", "Register name is too short.");
  }

  if (code.length < 2) {
    throw new SettingsError("BAD_REQUEST", "Register code is too short.");
  }

  const prisma = getPrisma();
  const location = await prisma.location.findFirst({
    where: {
      id: input.locationId,
      organizationId: membership.organization.id,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!location) {
    throw new SettingsError("NOT_FOUND", "Active register location was not found.");
  }

  const existingRegister = await prisma.register.findUnique({
    where: {
      locationId_code: {
        locationId: location.id,
        code,
      },
    },
    select: {
      name: true,
    },
  });

  if (existingRegister) {
    throw new SettingsError(
      "CONFLICT",
      `${existingRegister.name} already uses register code ${code}.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const register = await tx.register.create({
      data: {
        organizationId: membership.organization.id,
        locationId: location.id,
        name,
        code,
      },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: membership.organization.id,
        userId: membership.user.id,
        action: "CREATE",
        entity: "Register",
        entityId: register.id,
        description: `Created ${register.name} register for ${location.name}.`,
        metadata: {
          code: register.code,
          locationId: location.id,
        },
      },
    });

    return {
      ...register,
      locationName: location.name,
    };
  });
}

export async function inviteStaff(
  membership: CurrentMembership,
  input: InviteStaffInput
) {
  assertCanManageStaff(membership);

  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const uniqueLocationIds = [...new Set(input.locationIds)];

  if (name.length < 2) {
    throw new SettingsError("BAD_REQUEST", "Staff name is too short.");
  }

  if (!email.includes("@")) {
    throw new SettingsError("BAD_REQUEST", "Staff email is invalid.");
  }

  if (uniqueLocationIds.length === 0) {
    throw new SettingsError("BAD_REQUEST", "Select at least one location.");
  }

  const prisma = getPrisma();
  const locations = await prisma.location.findMany({
    where: {
      organizationId: membership.organization.id,
      id: {
        in: uniqueLocationIds,
      },
      isActive: true,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (locations.length !== uniqueLocationIds.length) {
    throw new SettingsError(
      "BAD_REQUEST",
      "One or more selected locations are unavailable."
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
    select: {
      id: true,
      name: true,
      email: true,
      memberships: {
        where: {
          organizationId: membership.organization.id,
        },
        select: {
          id: true,
        },
      },
    },
  });

  if (existingUser?.memberships.length) {
    throw new SettingsError(
      "CONFLICT",
      `${existingUser.name} already has access to this organization.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const user =
      existingUser ??
      (await tx.user.create({
        data: {
          clerkUserId: `pending:${email}`,
          name,
          email,
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      }));

    const staffMembership = await tx.membership.create({
      data: {
        organizationId: membership.organization.id,
        userId: user.id,
        role: input.role,
      },
      select: {
        id: true,
      },
    });

    await tx.membershipLocation.createMany({
      data: uniqueLocationIds.map((locationId) => ({
        membershipId: staffMembership.id,
        locationId,
      })),
    });

    await tx.activityLog.create({
      data: {
        organizationId: membership.organization.id,
        userId: membership.user.id,
        action: "CREATE",
        entity: "Membership",
        entityId: staffMembership.id,
        description: `Invited ${user.name} as ${formatLabel(input.role)}.`,
        metadata: {
          email: user.email,
          role: input.role,
          locationIds: uniqueLocationIds,
        },
      },
    });

    return {
      id: staffMembership.id,
      name: user.name,
      email: user.email,
      role: input.role,
      locationCount: uniqueLocationIds.length,
    };
  });
}
