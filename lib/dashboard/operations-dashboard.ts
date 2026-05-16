import "server-only";

import {
  PaymentMethod,
  RegisterSessionStatus,
  SaleStatus,
} from "@/generated/prisma/client";
import type { CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

type DashboardLocation = CurrentMembership["locations"][number];

export type OperationsMetric = {
  label: string;
  value: string;
  detail: string;
  trend: string;
  icon: "sales" | "profit" | "stock" | "register";
  tone: string;
};

export type OperationsRegister = {
  id: string;
  name: string;
  staff: string;
  status: "Open" | "Closed";
  expected: string;
};

export type OperationsPaymentMix = {
  label: string;
  amount: string;
  method: PaymentMethodValue;
  share: number;
};

export type OperationsSalesFlow = {
  label: string;
  amount: string;
  amountValue: number;
  receipts: number;
  share: number;
};

export type OperationsLowStockItem = {
  sku: string;
  name: string;
  stock: number;
  reorder: number;
};

export type OperationsRecentTransaction = {
  receipt: string;
  customer: string;
  total: string;
  method: string;
  time: string;
};

export type OperationsLocationBreakdown = {
  id: string;
  name: string;
  type: DashboardLocation["type"];
  sales: string;
  salesValue: number;
  receiptCount: number;
  lowStockCount: number;
  openRegisters: number;
  share: number;
};

export type OperationsDashboardData = {
  organization: {
    name: string;
    plan: string;
  };
  selectedLocation: DashboardLocation;
  locations: DashboardLocation[];
  businessDate: string;
  summaryLine: string;
  metrics: OperationsMetric[];
  registers: OperationsRegister[];
  paymentMix: OperationsPaymentMix[];
  salesFlow: OperationsSalesFlow[];
  locationBreakdown: OperationsLocationBreakdown[];
  lowStock: OperationsLowStockItem[];
  recentTransactions: OperationsRecentTransaction[];
};

const paymentMethodLabels: Record<PaymentMethodValue, string> = {
  [PaymentMethod.CASH]: "Cash",
  [PaymentMethod.GCASH]: "GCash",
  [PaymentMethod.MAYA]: "Maya",
  [PaymentMethod.CARD]: "Card",
  [PaymentMethod.BANK_TRANSFER]: "Bank transfer",
};

const wholeNumberFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "full",
  timeZone: "Asia/Manila",
});

const timeFormatter = new Intl.DateTimeFormat("en-PH", {
  hour: "numeric",
  minute: "2-digit",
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

function getManilaDayBounds(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  const start = new Date(Date.UTC(year, month - 1, day, -8, 0, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, day + 1, -8, 0, 0, 0));

  return { start, end };
}

function formatPercentageChange(today: number, previous: number) {
  if (previous <= 0) {
    return today > 0 ? "New today" : "No change";
  }

  const change = ((today - previous) / previous) * 100;
  const prefix = change >= 0 ? "+" : "";

  return `${prefix}${change.toFixed(1)}%`;
}

function formatPlan(plan?: string) {
  if (!plan) {
    return "No plan";
  }

  return `${plan.slice(0, 1)}${plan.slice(1).toLowerCase()} Plan`;
}

export async function getOperationsDashboardData(
  membership: CurrentMembership
): Promise<OperationsDashboardData> {
  const selectedLocation =
    membership.defaultLocation ?? membership.locations[0] ?? null;

  if (!selectedLocation) {
    throw new Error("Current membership does not have an active location.");
  }

  const prisma = getPrisma();
  const { start, end } = getManilaDayBounds();
  const previousStart = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const locationIds = membership.locations.map((location) => location.id);

  const baseSaleWhere = {
    organizationId: membership.organization.id,
    locationId: selectedLocation.id,
    status: {
      in: [
        SaleStatus.COMPLETED,
        SaleStatus.PARTIALLY_REFUNDED,
        SaleStatus.REFUNDED,
      ],
    },
  };

  const [
    todaySales,
    previousSales,
    lowStockCount,
    lowStockItems,
    registers,
    payments,
    recentSales,
    salesByLocation,
    inventoryByLocation,
    openSessionsByLocation,
  ] = await Promise.all([
    prisma.sale.aggregate({
      where: {
        ...baseSaleWhere,
        createdAt: { gte: start, lt: end },
      },
      _count: { _all: true },
      _sum: {
        grandTotal: true,
        grossProfit: true,
      },
    }),
    prisma.sale.aggregate({
      where: {
        ...baseSaleWhere,
        createdAt: { gte: previousStart, lt: start },
      },
      _sum: {
        grandTotal: true,
        grossProfit: true,
      },
    }),
    prisma.inventoryItem.count({
      where: {
        organizationId: membership.organization.id,
        locationId: selectedLocation.id,
        quantity: {
          lte: prisma.inventoryItem.fields.reorderLevel,
        },
      },
    }),
    prisma.inventoryItem.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: selectedLocation.id,
        quantity: {
          lte: prisma.inventoryItem.fields.reorderLevel,
        },
      },
      select: {
        quantity: true,
        reorderLevel: true,
        product: {
          select: {
            name: true,
            sku: true,
          },
        },
      },
      orderBy: [{ quantity: "asc" }, { product: { name: "asc" } }],
      take: 5,
    }),
    prisma.register.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: selectedLocation.id,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        sessions: {
          where: {
            status: RegisterSessionStatus.OPEN,
          },
          select: {
            expectedCash: true,
            openedBy: {
              select: {
                name: true,
              },
            },
          },
          orderBy: { openedAt: "desc" },
          take: 1,
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.payment.findMany({
      where: {
        organizationId: membership.organization.id,
        status: "PAID",
        sale: {
          locationId: selectedLocation.id,
          createdAt: { gte: start, lt: end },
        },
      },
      select: {
        method: true,
        amount: true,
      },
    }),
    prisma.sale.findMany({
      where: {
        ...baseSaleWhere,
        createdAt: { gte: start, lt: end },
      },
      select: {
        receiptNumber: true,
        grandTotal: true,
        createdAt: true,
        customer: {
          select: {
            name: true,
          },
        },
        payments: {
          select: {
            method: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.sale.groupBy({
      by: ["locationId"],
      where: {
        organizationId: membership.organization.id,
        locationId: { in: locationIds },
        status: {
          in: [
            SaleStatus.COMPLETED,
            SaleStatus.PARTIALLY_REFUNDED,
            SaleStatus.REFUNDED,
          ],
        },
        createdAt: { gte: start, lt: end },
      },
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.inventoryItem.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: { in: locationIds },
      },
      select: {
        locationId: true,
        quantity: true,
        reorderLevel: true,
      },
    }),
    prisma.registerSession.groupBy({
      by: ["locationId"],
      where: {
        organizationId: membership.organization.id,
        locationId: { in: locationIds },
        status: RegisterSessionStatus.OPEN,
      },
      _count: { _all: true },
    }),
  ]);

  const todaySalesTotal = toNumber(todaySales._sum.grandTotal);
  const todayGrossProfit = toNumber(todaySales._sum.grossProfit);
  const previousSalesTotal = toNumber(previousSales._sum.grandTotal);
  const previousGrossProfit = toNumber(previousSales._sum.grossProfit);
  const receiptCount = todaySales._count._all;
  const grossMargin =
    todaySalesTotal > 0 ? (todayGrossProfit / todaySalesTotal) * 100 : 0;
  const openRegisters = registers.filter(
    (register) => register.sessions.length > 0
  ).length;
  const closedRegisters = Math.max(0, registers.length - openRegisters);

  const paymentTotals = new Map<PaymentMethodValue, number>();

  for (const payment of payments) {
    paymentTotals.set(
      payment.method,
      (paymentTotals.get(payment.method) ?? 0) + toNumber(payment.amount)
    );
  }

  const totalPaymentAmount = [...paymentTotals.values()].reduce(
    (sum, amount) => sum + amount,
    0
  );
  const salesFlowRows = [...recentSales].reverse();
  const maxFlowAmount = Math.max(
    ...salesFlowRows.map((sale) => toNumber(sale.grandTotal)),
    1
  );
  const salesByLocationId = new Map(
    salesByLocation.map((locationSales) => [
      locationSales.locationId,
      locationSales,
    ])
  );
  const lowStockByLocationId = new Map<string, number>();

  for (const inventoryItem of inventoryByLocation) {
    if (inventoryItem.quantity <= inventoryItem.reorderLevel) {
      lowStockByLocationId.set(
        inventoryItem.locationId,
        (lowStockByLocationId.get(inventoryItem.locationId) ?? 0) + 1
      );
    }
  }

  const openSessionsByLocationId = new Map(
    openSessionsByLocation.map((locationSessions) => [
      locationSessions.locationId,
      locationSessions._count._all,
    ])
  );
  const maxLocationSales = Math.max(
    ...salesByLocation.map((locationSales) =>
      toNumber(locationSales._sum.grandTotal)
    ),
    1
  );

  return {
    organization: {
      name: membership.organization.name,
      plan: formatPlan(membership.organization.subscription?.plan),
    },
    selectedLocation,
    locations: membership.locations,
    businessDate: dateFormatter.format(start),
    summaryLine: `${membership.organization.name} is selling from ${selectedLocation.name} with ${openRegisters} active register sessions across ${membership.locations.length} accessible locations.`,
    metrics: [
      {
        label: "Today's sales",
        value: formatPhp(todaySalesTotal),
        detail: `${receiptCount} receipts`,
        trend: formatPercentageChange(todaySalesTotal, previousSalesTotal),
        tone: "bg-chart-1/10 text-chart-1",
        icon: "sales",
      },
      {
        label: "Gross profit",
        value: formatPhp(todayGrossProfit),
        detail: `${grossMargin.toFixed(1)}% margin`,
        trend: formatPercentageChange(todayGrossProfit, previousGrossProfit),
        tone: "bg-chart-2/10 text-chart-2",
        icon: "profit",
      },
      {
        label: "Low stock",
        value: `${lowStockCount} SKUs`,
        detail:
          lowStockCount === 1
            ? "1 needs reorder today"
            : `${lowStockCount} need reorder today`,
        trend:
          lowStockItems.length > 0
            ? `${lowStockItems[0]?.product.sku} most urgent`
            : "All stocked",
        tone: "bg-chart-3/10 text-chart-3",
        icon: "stock",
      },
      {
        label: "Register status",
        value: `${openRegisters} open`,
        detail:
          closedRegisters === 1
            ? "1 register closed"
            : `${closedRegisters} registers closed`,
        trend:
          registers.length > 0
            ? `${registers.length} configured`
            : "No registers",
        tone: "bg-chart-5/10 text-chart-5",
        icon: "register",
      },
    ],
    registers: registers.map((register) => {
      const openSession = register.sessions[0];

      return {
        id: register.id,
        name: register.name,
        staff: openSession?.openedBy.name ?? "Unassigned",
        status: openSession ? "Open" : "Closed",
        expected: openSession
          ? formatPhp(toNumber(openSession.expectedCash))
          : "PHP 0",
      };
    }),
    paymentMix: [...paymentTotals.entries()]
      .sort(([, left], [, right]) => right - left)
      .map(([method, amount]) => ({
        label: paymentMethodLabels[method],
        method,
        amount: formatPhp(amount),
        share:
          totalPaymentAmount > 0
            ? Math.round((amount / totalPaymentAmount) * 100)
            : 0,
      })),
    salesFlow: salesFlowRows.map((sale) => {
      const amountValue = toNumber(sale.grandTotal);

      return {
        label: timeFormatter.format(sale.createdAt),
        amount: formatPhp(amountValue),
        amountValue,
        receipts: 1,
        share:
          amountValue > 0
            ? Math.max(8, Math.round((amountValue / maxFlowAmount) * 100))
            : 0,
      };
    }),
    locationBreakdown: membership.locations.map((location) => {
      const locationSales = salesByLocationId.get(location.id);
      const salesValue = toNumber(locationSales?._sum.grandTotal);
      const share =
        salesValue > 0
          ? Math.max(8, Math.round((salesValue / maxLocationSales) * 100))
          : 0;

      return {
        id: location.id,
        name: location.name,
        type: location.type,
        sales: formatPhp(salesValue),
        salesValue,
        receiptCount: locationSales?._count._all ?? 0,
        lowStockCount: lowStockByLocationId.get(location.id) ?? 0,
        openRegisters: openSessionsByLocationId.get(location.id) ?? 0,
        share,
      };
    }),
    lowStock: lowStockItems.map((item) => ({
      sku: item.product.sku,
      name: item.product.name,
      stock: item.quantity,
      reorder: item.reorderLevel,
    })),
    recentTransactions: recentSales.slice(0, 6).map((sale) => {
      const methods = [
        ...new Set(
          sale.payments.map((payment) => paymentMethodLabels[payment.method])
        ),
      ];

      return {
        receipt: sale.receiptNumber,
        customer: sale.customer?.name ?? "Walk-in sale",
        total: formatPhp(toNumber(sale.grandTotal)),
        method: methods.length > 0 ? methods.join(" + ") : "No payment",
        time: timeFormatter.format(sale.createdAt),
      };
    }),
  };
}
