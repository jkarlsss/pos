import "server-only";

import {
  CustomerType,
  ReturnStatus,
  SaleStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type { CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type CustomerErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";
type CustomerTypeValue = (typeof CustomerType)[keyof typeof CustomerType];

export class CustomerError extends Error {
  constructor(
    readonly code: CustomerErrorCode,
    message: string
  ) {
    super(message);
    this.name = "CustomerError";
  }
}

export type CustomerWorkspaceMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "customers" | "vip" | "points" | "repeat";
  tone: string;
};

export type CustomerRecentSale = {
  id: string;
  receiptNumber: string;
  status: string;
  location: string;
  cashier: string;
  total: string;
  grossProfit: string;
  createdAt: string;
};

export type CustomerRecentReturn = {
  id: string;
  returnNumber: string;
  reason: string;
  refundAmount: string;
  createdAt: string;
};

export type CustomerProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  customerType: CustomerTypeValue;
  customerTypeLabel: string;
  loyaltyPoints: number;
  contactLine: string;
  createdAt: string;
  updatedAt: string;
  saleCount: number;
  totalSpent: string;
  totalSpentValue: number;
  grossProfit: string;
  returnCount: number;
  refundTotal: string;
  lastVisit: string;
  averageTicket: string;
  recentSales: CustomerRecentSale[];
  recentReturns: CustomerRecentReturn[];
};

export type CustomerTypePressure = {
  label: string;
  customerCount: number;
  loyaltyPoints: number;
  totalSpent: string;
  share: number;
};

export type CustomersWorkspaceData = {
  role: MembershipRole;
  summaryLine: string;
  metrics: CustomerWorkspaceMetric[];
  customers: CustomerProfile[];
  typePressure: CustomerTypePressure[];
};

export type CreateCustomerInput = {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  customerType: CustomerTypeValue;
};

export type AdjustLoyaltyInput = {
  customerId: string;
  pointsDelta: number;
  reason: string;
};

const wholeNumberFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

function formatPhp(value: number) {
  return `PHP ${wholeNumberFormatter.format(value)}`;
}

function toNumber(value: unknown) {
  if (typeof value === "number") {
    return value;
  }

  if (value && typeof value === "object" && "toString" in value) {
    return Number(value.toString());
  }

  return Number(value ?? 0);
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function normalizeNullableText(value: string | null | undefined) {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

export async function getCustomersWorkspaceData(
  membership: CurrentMembership
): Promise<CustomersWorkspaceData> {
  const prisma = getPrisma();

  const [customers, salesByCustomer, returnsByCustomer] = await Promise.all([
    prisma.customer.findMany({
      where: {
        organizationId: membership.organization.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        customerType: true,
        loyaltyPoints: true,
        createdAt: true,
        updatedAt: true,
        sales: {
          select: {
            id: true,
            receiptNumber: true,
            status: true,
            grandTotal: true,
            grossProfit: true,
            createdAt: true,
            location: {
              select: {
                name: true,
              },
            },
            cashier: {
              select: {
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 6,
        },
        returns: {
          where: {
            status: ReturnStatus.COMPLETED,
          },
          select: {
            id: true,
            returnNumber: true,
            reason: true,
            refundAmount: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 4,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
      take: 120,
    }),
    prisma.sale.groupBy({
      by: ["customerId"],
      where: {
        organizationId: membership.organization.id,
        customerId: {
          not: null,
        },
        status: {
          in: [
            SaleStatus.COMPLETED,
            SaleStatus.PARTIALLY_REFUNDED,
            SaleStatus.REFUNDED,
          ],
        },
      },
      _count: {
        id: true,
      },
      _sum: {
        grandTotal: true,
        grossProfit: true,
      },
      _max: {
        createdAt: true,
      },
    }),
    prisma.return.groupBy({
      by: ["customerId"],
      where: {
        organizationId: membership.organization.id,
        customerId: {
          not: null,
        },
        status: ReturnStatus.COMPLETED,
      },
      _count: {
        id: true,
      },
      _sum: {
        refundAmount: true,
      },
    }),
  ]);

  const salesSummaryByCustomer = new Map(
    salesByCustomer
      .filter((summary) => summary.customerId)
      .map((summary) => [summary.customerId, summary])
  );
  const returnSummaryByCustomer = new Map(
    returnsByCustomer
      .filter((summary) => summary.customerId)
      .map((summary) => [summary.customerId, summary])
  );

  const profiles = customers.map((customer) => {
    const salesSummary = salesSummaryByCustomer.get(customer.id);
    const returnSummary = returnSummaryByCustomer.get(customer.id);
    const saleCount = salesSummary?._count.id ?? 0;
    const totalSpentValue = toNumber(salesSummary?._sum.grandTotal);
    const grossProfitValue = toNumber(salesSummary?._sum.grossProfit);
    const returnCount = returnSummary?._count.id ?? 0;
    const refundTotalValue = toNumber(returnSummary?._sum.refundAmount);
    const averageTicket = saleCount > 0 ? totalSpentValue / saleCount : 0;
    const contactLine =
      [customer.email, customer.phone].filter(Boolean).join(" / ") ||
      "No contact saved";

    return {
      id: customer.id,
      name: customer.name,
      email: customer.email ?? "No email",
      phone: customer.phone ?? "No phone",
      address: customer.address ?? "No address",
      customerType: customer.customerType,
      customerTypeLabel: formatLabel(customer.customerType),
      loyaltyPoints: customer.loyaltyPoints,
      contactLine,
      createdAt: dateFormatter.format(customer.createdAt),
      updatedAt: dateFormatter.format(customer.updatedAt),
      saleCount,
      totalSpent: formatPhp(totalSpentValue),
      totalSpentValue,
      grossProfit: formatPhp(grossProfitValue),
      returnCount,
      refundTotal: formatPhp(refundTotalValue),
      lastVisit: salesSummary?._max.createdAt
        ? dateFormatter.format(salesSummary._max.createdAt)
        : "No purchases yet",
      averageTicket: formatPhp(averageTicket),
      recentSales: customer.sales.map((sale) => ({
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        status: formatLabel(sale.status),
        location: sale.location.name,
        cashier: sale.cashier.name,
        total: formatPhp(toNumber(sale.grandTotal)),
        grossProfit: formatPhp(toNumber(sale.grossProfit)),
        createdAt: dateFormatter.format(sale.createdAt),
      })),
      recentReturns: customer.returns.map((saleReturn) => ({
        id: saleReturn.id,
        returnNumber: saleReturn.returnNumber,
        reason: saleReturn.reason ?? "Customer return",
        refundAmount: formatPhp(toNumber(saleReturn.refundAmount)),
        createdAt: dateFormatter.format(saleReturn.createdAt),
      })),
    };
  });

  const totalLoyaltyPoints = profiles.reduce(
    (sum, customer) => sum + customer.loyaltyPoints,
    0
  );
  const vipCustomers = profiles.filter(
    (customer) => customer.customerType === CustomerType.VIP
  ).length;
  const repeatCustomers = profiles.filter(
    (customer) => customer.saleCount > 1
  ).length;
  const typePressure = new Map<
    CustomerTypeValue,
    {
      customerCount: number;
      loyaltyPoints: number;
      totalSpentValue: number;
    }
  >();

  for (const customer of profiles) {
    const current = typePressure.get(customer.customerType) ?? {
      customerCount: 0,
      loyaltyPoints: 0,
      totalSpentValue: 0,
    };

    current.customerCount += 1;
    current.loyaltyPoints += customer.loyaltyPoints;
    current.totalSpentValue += customer.totalSpentValue;
    typePressure.set(customer.customerType, current);
  }

  const maxTypeSpend = Math.max(
    ...[...typePressure.values()].map((type) => type.totalSpentValue),
    1
  );

  return {
    role: membership.role,
    summaryLine: `${profiles.length} customers, ${vipCustomers} VIPs, ${wholeNumberFormatter.format(totalLoyaltyPoints)} active loyalty points.`,
    metrics: [
      {
        label: "Customers",
        value: wholeNumberFormatter.format(profiles.length),
        detail: "Saved profiles",
        icon: "customers",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "VIPs",
        value: wholeNumberFormatter.format(vipCustomers),
        detail: "High-touch customer type",
        icon: "vip",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Loyalty points",
        value: wholeNumberFormatter.format(totalLoyaltyPoints),
        detail: "Current outstanding balance",
        icon: "points",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Repeat customers",
        value: wholeNumberFormatter.format(repeatCustomers),
        detail: "More than one attached sale",
        icon: "repeat",
        tone: "bg-chart-4/10 text-chart-4",
      },
    ],
    customers: profiles,
    typePressure: [...typePressure.entries()].map(([type, pressure]) => ({
      label: formatLabel(type),
      customerCount: pressure.customerCount,
      loyaltyPoints: pressure.loyaltyPoints,
      totalSpent: formatPhp(pressure.totalSpentValue),
      share:
        pressure.totalSpentValue > 0
          ? Math.max(8, Math.round((pressure.totalSpentValue / maxTypeSpend) * 100))
          : 0,
    })),
  };
}

export async function createCustomer(
  membership: CurrentMembership,
  input: CreateCustomerInput
) {
  const name = input.name.trim();
  const email = normalizeNullableText(input.email)?.toLowerCase() ?? null;
  const phone = normalizeNullableText(input.phone);
  const address = normalizeNullableText(input.address);

  if (name.length < 2) {
    throw new CustomerError("BAD_REQUEST", "Customer name is too short.");
  }

  if (!email && !phone) {
    throw new CustomerError("BAD_REQUEST", "Add either an email or phone number.");
  }

  const prisma = getPrisma();
  const existingCustomer = await prisma.customer.findFirst({
    where: {
      organizationId: membership.organization.id,
      OR: [
        email ? { email } : undefined,
        phone ? { phone } : undefined,
      ].filter((item): item is { email: string } | { phone: string } =>
        Boolean(item)
      ),
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (existingCustomer) {
    throw new CustomerError(
      "CONFLICT",
      `${existingCustomer.name} already uses that contact detail.`
    );
  }

  const customer = await prisma.customer.create({
    data: {
      organizationId: membership.organization.id,
      name,
      email,
      phone,
      address,
      customerType: input.customerType,
    },
    select: {
      id: true,
      name: true,
      customerType: true,
      loyaltyPoints: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      organizationId: membership.organization.id,
      userId: membership.user.id,
      action: "CREATE",
      entity: "Customer",
      entityId: customer.id,
      description: `Created customer profile for ${customer.name}.`,
      metadata: {
        customerType: customer.customerType,
      },
    },
  });

  return customer;
}

export async function adjustLoyalty(
  membership: CurrentMembership,
  input: AdjustLoyaltyInput
) {
  const pointsDelta = Math.trunc(input.pointsDelta);
  const reason = input.reason.trim();

  if (!Number.isInteger(input.pointsDelta) || pointsDelta === 0) {
    throw new CustomerError("BAD_REQUEST", "Point adjustment must be a non-zero whole number.");
  }

  if (reason.length < 3) {
    throw new CustomerError("BAD_REQUEST", "Add a clear loyalty adjustment reason.");
  }

  const prisma = getPrisma();
  const customer = await prisma.customer.findFirst({
    where: {
      id: input.customerId,
      organizationId: membership.organization.id,
    },
    select: {
      id: true,
      name: true,
      loyaltyPoints: true,
    },
  });

  if (!customer) {
    throw new CustomerError("NOT_FOUND", "Customer was not found.");
  }

  const nextPoints = customer.loyaltyPoints + pointsDelta;

  if (nextPoints < 0) {
    throw new CustomerError("BAD_REQUEST", "Loyalty points cannot go below zero.");
  }

  const updatedCustomer = await prisma.customer.update({
    where: {
      id: customer.id,
    },
    data: {
      loyaltyPoints: nextPoints,
    },
    select: {
      id: true,
      name: true,
      loyaltyPoints: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      organizationId: membership.organization.id,
      userId: membership.user.id,
      action: "UPDATE",
      entity: "Customer",
      entityId: customer.id,
      description: `Adjusted loyalty points for ${customer.name}.`,
      metadata: {
        reason,
        pointsDelta,
        beforePoints: customer.loyaltyPoints,
        afterPoints: nextPoints,
      },
    },
  });

  return {
    ...updatedCustomer,
    pointsDelta,
    reason,
  };
}
