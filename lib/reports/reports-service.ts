import "server-only";

import {
  PaymentMethod,
  PaymentStatus,
  ReturnStatus,
  SaleStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type {
  CurrentLocation,
  CurrentMembership,
} from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

export type ReportsPeriod = "TODAY" | "7D" | "30D";

type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

type ReportScope = {
  selectedLocationId: string;
  selectedLocationName: string;
  locationIds: string[];
  locations: CurrentLocation[];
};

export type ReportsMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "sales" | "profit" | "receipts" | "refunds";
  tone: string;
};

export type ReportsPaymentMix = {
  method: PaymentMethodValue;
  label: string;
  amount: string;
  share: number;
};

export type ReportsLocationPerformance = {
  id: string;
  name: string;
  sales: string;
  salesValue: number;
  grossProfit: string;
  receipts: number;
  margin: string;
  share: number;
};

export type ReportsCashierPerformance = {
  cashier: string;
  sales: string;
  receipts: number;
  averageTicket: string;
  share: number;
};

export type ReportsProductPerformance = {
  productName: string;
  sku: string | null;
  quantity: number;
  sales: string;
  grossProfit: string;
  share: number;
};

export type ReportsRegisterSummary = {
  id: string;
  register: string;
  location: string;
  openedBy: string;
  closedBy: string;
  status: string;
  openedAt: string;
  reconciledAt: string;
  expectedCash: string;
  countedCash: string;
  cashDifference: string;
};

export type ReportsDailySales = {
  label: string;
  sales: string;
  salesValue: number;
  receipts: number;
  grossProfit: string;
  share: number;
};

export type ReportsRecentReceipt = {
  id: string;
  receiptNumber: string;
  customer: string;
  location: string;
  cashier: string;
  status: string;
  total: string;
  grossProfit: string;
  createdAt: string;
};

export type ReportsWorkspaceData = {
  role: MembershipRole;
  period: ReportsPeriod;
  periodLabel: string;
  selectedLocationId: string;
  selectedLocationName: string;
  locations: CurrentLocation[];
  summaryLine: string;
  metrics: ReportsMetric[];
  dailySales: ReportsDailySales[];
  paymentMix: ReportsPaymentMix[];
  locationPerformance: ReportsLocationPerformance[];
  cashierPerformance: ReportsCashierPerformance[];
  productPerformance: ReportsProductPerformance[];
  registerSummary: ReportsRegisterSummary[];
  recentReceipts: ReportsRecentReceipt[];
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
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-PH", {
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

function getManilaTodayStart(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  return new Date(Date.UTC(year, month - 1, day, -8, 0, 0, 0));
}

function getPeriodBounds(period: ReportsPeriod) {
  const todayStart = getManilaTodayStart();
  const dayMs = 24 * 60 * 60 * 1000;
  const end = new Date(todayStart.getTime() + dayMs);
  const days = period === "TODAY" ? 1 : period === "7D" ? 7 : 30;
  const start = new Date(end.getTime() - days * dayMs);

  return {
    start,
    end,
    days,
    label:
      period === "TODAY"
        ? "Today"
        : period === "7D"
          ? "Last 7 days"
          : "Last 30 days",
  };
}

function getReportScope(
  membership: CurrentMembership,
  locationId?: string
): ReportScope {
  const locations = membership.locations.filter(
    (location) => location.type === "SELLING"
  );

  if (locations.length === 0) {
    throw new Error("No selling locations are available for reporting.");
  }

  if (locationId && locationId !== "ALL") {
    const selectedLocation = locations.find(
      (location) => location.id === locationId
    );

    if (!selectedLocation) {
      throw new Error("Selected reporting location is not available.");
    }

    return {
      selectedLocationId: selectedLocation.id,
      selectedLocationName: selectedLocation.name,
      locationIds: [selectedLocation.id],
      locations,
    };
  }

  return {
    selectedLocationId: "ALL",
    selectedLocationName: "All selling locations",
    locationIds: locations.map((location) => location.id),
    locations,
  };
}

function buildDayKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  const day = parts.find((part) => part.type === "day")?.value ?? "00";

  return `${year}-${month}-${day}`;
}

function buildDayLabel(dayKey: string) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, -8));

  return dateFormatter.format(date);
}

export async function getReportsWorkspaceData(
  membership: CurrentMembership,
  input: {
    locationId?: string;
    period?: ReportsPeriod;
  } = {}
): Promise<ReportsWorkspaceData> {
  const period = input.period ?? "7D";
  const scope = getReportScope(membership, input.locationId);
  const { start, end, days, label: periodLabel } = getPeriodBounds(period);
  const prisma = getPrisma();
  const activeSaleStatuses = [
    SaleStatus.COMPLETED,
    SaleStatus.PARTIALLY_REFUNDED,
    SaleStatus.REFUNDED,
  ];
  const baseSaleWhere = {
    organizationId: membership.organization.id,
    locationId: {
      in: scope.locationIds,
    },
    status: {
      in: activeSaleStatuses,
    },
    createdAt: {
      gte: start,
      lt: end,
    },
  };

  const [
    sales,
    payments,
    returns,
    saleItems,
    registerSessions,
  ] = await Promise.all([
    prisma.sale.findMany({
      where: baseSaleWhere,
      select: {
        id: true,
        receiptNumber: true,
        status: true,
        grandTotal: true,
        totalCost: true,
        grossProfit: true,
        createdAt: true,
        locationId: true,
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
        customer: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 200,
    }),
    prisma.payment.findMany({
      where: {
        organizationId: membership.organization.id,
        status: PaymentStatus.PAID,
        sale: baseSaleWhere,
      },
      select: {
        method: true,
        amount: true,
      },
    }),
    prisma.return.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: {
          in: scope.locationIds,
        },
        status: ReturnStatus.COMPLETED,
        createdAt: {
          gte: start,
          lt: end,
        },
      },
      select: {
        refundAmount: true,
      },
    }),
    prisma.saleItem.findMany({
      where: {
        sale: baseSaleWhere,
      },
      select: {
        productId: true,
        productName: true,
        sku: true,
        quantity: true,
        total: true,
        costPrice: true,
      },
    }),
    prisma.registerSession.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: {
          in: scope.locationIds,
        },
        openedAt: {
          gte: start,
          lt: end,
        },
      },
      select: {
        id: true,
        status: true,
        openingCash: true,
        expectedCash: true,
        countedCash: true,
        cashDifference: true,
        openedAt: true,
        reconciledAt: true,
        location: {
          select: {
            name: true,
          },
        },
        register: {
          select: {
            name: true,
          },
        },
        openedBy: {
          select: {
            name: true,
          },
        },
        closedBy: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        openedAt: "desc",
      },
      take: 30,
    }),
  ]);

  const totalSales = sales.reduce(
    (sum, sale) => sum + toNumber(sale.grandTotal),
    0
  );
  const grossProfit = sales.reduce(
    (sum, sale) => sum + toNumber(sale.grossProfit),
    0
  );
  const refundTotal = returns.reduce(
    (sum, saleReturn) => sum + toNumber(saleReturn.refundAmount),
    0
  );
  const receiptCount = sales.length;
  const averageTicket = receiptCount > 0 ? totalSales / receiptCount : 0;
  const margin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;

  const dayTotals = new Map<
    string,
    { salesValue: number; grossProfitValue: number; receipts: number }
  >();

  for (let index = 0; index < days; index += 1) {
    const day = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);

    dayTotals.set(buildDayKey(day), {
      salesValue: 0,
      grossProfitValue: 0,
      receipts: 0,
    });
  }

  for (const sale of sales) {
    const key = buildDayKey(sale.createdAt);
    const current = dayTotals.get(key) ?? {
      salesValue: 0,
      grossProfitValue: 0,
      receipts: 0,
    };

    current.salesValue += toNumber(sale.grandTotal);
    current.grossProfitValue += toNumber(sale.grossProfit);
    current.receipts += 1;
    dayTotals.set(key, current);
  }

  const maxDailySales = Math.max(
    ...[...dayTotals.values()].map((day) => day.salesValue),
    1
  );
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
  const locationTotals = new Map<
    string,
    { salesValue: number; grossProfitValue: number; receipts: number }
  >();
  const locationNames = new Map(
    scope.locations.map((location) => [location.id, location.name])
  );

  for (const location of scope.locations) {
    locationTotals.set(location.id, {
      salesValue: 0,
      grossProfitValue: 0,
      receipts: 0,
    });
  }

  for (const sale of sales) {
    const current = locationTotals.get(sale.locationId) ?? {
      salesValue: 0,
      grossProfitValue: 0,
      receipts: 0,
    };

    current.salesValue += toNumber(sale.grandTotal);
    current.grossProfitValue += toNumber(sale.grossProfit);
    current.receipts += 1;
    locationTotals.set(sale.locationId, current);
  }

  const maxLocationSales = Math.max(
    ...[...locationTotals.values()].map((location) => location.salesValue),
    1
  );
  const cashierTotals = new Map<
    string,
    { salesValue: number; receipts: number }
  >();

  for (const sale of sales) {
    const current = cashierTotals.get(sale.cashier.name) ?? {
      salesValue: 0,
      receipts: 0,
    };

    current.salesValue += toNumber(sale.grandTotal);
    current.receipts += 1;
    cashierTotals.set(sale.cashier.name, current);
  }

  const maxCashierSales = Math.max(
    ...[...cashierTotals.values()].map((cashier) => cashier.salesValue),
    1
  );
  const productTotals = new Map<
    string,
    {
      productName: string;
      sku: string | null;
      quantity: number;
      salesValue: number;
      grossProfitValue: number;
    }
  >();

  for (const item of saleItems) {
    const current = productTotals.get(item.productId) ?? {
      productName: item.productName,
      sku: item.sku,
      quantity: 0,
      salesValue: 0,
      grossProfitValue: 0,
    };
    const salesValue = toNumber(item.total);
    const costValue = toNumber(item.costPrice) * item.quantity;

    current.quantity += item.quantity;
    current.salesValue += salesValue;
    current.grossProfitValue += salesValue - costValue;
    productTotals.set(item.productId, current);
  }

  const maxProductSales = Math.max(
    ...[...productTotals.values()].map((product) => product.salesValue),
    1
  );

  return {
    role: membership.role,
    period,
    periodLabel,
    selectedLocationId: scope.selectedLocationId,
    selectedLocationName: scope.selectedLocationName,
    locations: scope.locations,
    summaryLine: `${periodLabel} report for ${scope.selectedLocationName}: ${receiptCount} receipts, ${formatPhp(totalSales)} sales, ${formatPhp(grossProfit)} gross profit.`,
    metrics: [
      {
        label: "Sales",
        value: formatPhp(totalSales),
        detail: `${receiptCount} receipts`,
        icon: "sales",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Gross profit",
        value: formatPhp(grossProfit),
        detail: `${margin.toFixed(1)}% margin`,
        icon: "profit",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Average ticket",
        value: formatPhp(averageTicket),
        detail: "Across active receipts",
        icon: "receipts",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Refunds",
        value: formatPhp(refundTotal),
        detail:
          returns.length === 1
            ? "1 completed return"
            : `${returns.length} completed returns`,
        icon: "refunds",
        tone: "bg-chart-5/10 text-chart-5",
      },
    ],
    dailySales: [...dayTotals.entries()].map(([dayKey, totals]) => ({
      label: period === "TODAY" ? "Today" : buildDayLabel(dayKey),
      sales: formatPhp(totals.salesValue),
      salesValue: totals.salesValue,
      receipts: totals.receipts,
      grossProfit: formatPhp(totals.grossProfitValue),
      share:
        totals.salesValue > 0
          ? Math.max(8, Math.round((totals.salesValue / maxDailySales) * 100))
          : 0,
    })),
    paymentMix: [...paymentTotals.entries()]
      .sort(([, left], [, right]) => right - left)
      .map(([method, amount]) => ({
        method,
        label: paymentMethodLabels[method],
        amount: formatPhp(amount),
        share:
          totalPaymentAmount > 0
            ? Math.max(8, Math.round((amount / totalPaymentAmount) * 100))
            : 0,
      })),
    locationPerformance: [...locationTotals.entries()]
      .map(([locationId, totals]) => {
        const locationMargin =
          totals.salesValue > 0
            ? (totals.grossProfitValue / totals.salesValue) * 100
            : 0;

        return {
          id: locationId,
          name: locationNames.get(locationId) ?? "Unknown location",
          sales: formatPhp(totals.salesValue),
          salesValue: totals.salesValue,
          grossProfit: formatPhp(totals.grossProfitValue),
          receipts: totals.receipts,
          margin: `${locationMargin.toFixed(1)}%`,
          share:
            totals.salesValue > 0
              ? Math.max(
                  8,
                  Math.round((totals.salesValue / maxLocationSales) * 100)
                )
              : 0,
        };
      })
      .sort((left, right) => right.salesValue - left.salesValue),
    cashierPerformance: [...cashierTotals.entries()]
      .map(([cashier, totals]) => ({
        cashier,
        sales: formatPhp(totals.salesValue),
        receipts: totals.receipts,
        averageTicket: formatPhp(
          totals.receipts > 0 ? totals.salesValue / totals.receipts : 0
        ),
        share:
          totals.salesValue > 0
            ? Math.max(
                8,
                Math.round((totals.salesValue / maxCashierSales) * 100)
              )
            : 0,
      }))
      .sort((left, right) => right.receipts - left.receipts),
    productPerformance: [...productTotals.values()]
      .map((product) => ({
        productName: product.productName,
        sku: product.sku,
        quantity: product.quantity,
        sales: formatPhp(product.salesValue),
        grossProfit: formatPhp(product.grossProfitValue),
        share:
          product.salesValue > 0
            ? Math.max(
                8,
                Math.round((product.salesValue / maxProductSales) * 100)
              )
            : 0,
      }))
      .sort((left, right) => right.quantity - left.quantity)
      .slice(0, 8),
    registerSummary: registerSessions.map((session) => ({
      id: session.id,
      register: session.register.name,
      location: session.location.name,
      openedBy: session.openedBy.name,
      closedBy: session.closedBy?.name ?? "Still open",
      status: formatLabel(session.status),
      openedAt: dateTimeFormatter.format(session.openedAt),
      reconciledAt: session.reconciledAt
        ? dateTimeFormatter.format(session.reconciledAt)
        : "Not reconciled",
      expectedCash: formatPhp(toNumber(session.expectedCash)),
      countedCash: session.countedCash
        ? formatPhp(toNumber(session.countedCash))
        : "Not counted",
      cashDifference: session.cashDifference
        ? formatPhp(toNumber(session.cashDifference))
        : "PHP 0",
    })),
    recentReceipts: sales.slice(0, 10).map((sale) => ({
      id: sale.id,
      receiptNumber: sale.receiptNumber,
      customer: sale.customer?.name ?? "Walk-in sale",
      location: sale.location.name,
      cashier: sale.cashier.name,
      status: formatLabel(sale.status),
      total: formatPhp(toNumber(sale.grandTotal)),
      grossProfit: formatPhp(toNumber(sale.grossProfit)),
      createdAt: dateTimeFormatter.format(sale.createdAt),
    })),
  };
}
