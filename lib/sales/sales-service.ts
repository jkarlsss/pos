import "server-only";

import {
  InventoryMovementType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReturnStatus,
  SaleStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type { CurrentLocation, CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type SalesErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";
type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];
type SaleStatusValue = (typeof SaleStatus)[keyof typeof SaleStatus];

export class SalesError extends Error {
  constructor(
    readonly code: SalesErrorCode,
    message: string
  ) {
    super(message);
    this.name = "SalesError";
  }
}

export type SalesWorkspaceMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "sales" | "receipts" | "average" | "profit";
  tone: string;
};

export type SalesWorkspacePaymentMix = {
  method: PaymentMethodValue;
  label: string;
  amount: string;
  share: number;
};

export type SalesWorkspaceCashierActivity = {
  cashier: string;
  receipts: number;
  sales: string;
  share: number;
};

export type SalesWorkspaceCashDrawerSession = {
  id: string;
  register: string;
  status: string;
  statusLabel: string;
  lifecycleNote: string;
  openedBy: string;
  closedBy: string;
  openedAt: string;
  closedAt: string;
  openingCash: string;
  expectedCash: string;
  countedCash: string;
  cashDifference: string;
  cashDifferenceValue: number | null;
  cashNet: string;
  receiptCount: number;
};

export type SalesReceiptItem = {
  id: string;
  name: string;
  sku: string | null;
  quantity: number;
  returnedQuantity: number;
  returnableQuantity: number;
  unitPrice: string;
  unitPriceValue: number;
  total: string;
  stockBeforeSale: number;
  stockAfterSale: number;
};

export type SalesReceiptReturn = {
  id: string;
  returnNumber: string;
  reason: string;
  refundAmount: string;
  itemCount: number;
  processedBy: string;
  createdAt: string;
};

export type SalesReceiptPayment = {
  id: string;
  method: PaymentMethodValue;
  label: string;
  amount: string;
  referenceNo: string;
  change: string;
  status: string;
};

export type SalesReceipt = {
  id: string;
  receiptNumber: string;
  status: SaleStatusValue;
  statusLabel: string;
  canVoid: boolean;
  canReturn: boolean;
  lifecycleNote: string;
  customer: string;
  cashier: string;
  register: string;
  registerSessionStatus: string;
  createdAt: string;
  createdTime: string;
  subtotal: string;
  grandTotal: string;
  grossProfit: string;
  amountPaid: string;
  change: string;
  itemCount: number;
  paymentSummary: string;
  payments: SalesReceiptPayment[];
  items: SalesReceiptItem[];
  returns: SalesReceiptReturn[];
};

export type VoidSaleInput = {
  locationId?: string;
  saleId: string;
  reason: string;
};

export type ProcessReturnInput = {
  locationId?: string;
  saleId: string;
  reason: string;
  items: {
    saleItemId: string;
    quantity: number;
  }[];
};

export type SalesWorkspaceData = {
  location: CurrentLocation;
  locations: CurrentLocation[];
  role: MembershipRole;
  businessDate: string;
  summaryLine: string;
  metrics: SalesWorkspaceMetric[];
  paymentMix: SalesWorkspacePaymentMix[];
  cashierActivity: SalesWorkspaceCashierActivity[];
  cashDrawerSessions: SalesWorkspaceCashDrawerSession[];
  receipts: SalesReceipt[];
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

const receiptDateFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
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

function toCents(value: number) {
  return Math.round(value * 100);
}

function money(cents: number) {
  return (cents / 100).toFixed(2);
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

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function generateReturnNumber(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  const stamp = `${getPart("year")}${getPart("month")}${getPart("day")}`;
  const time = `${getPart("hour")}${getPart("minute")}${getPart("second")}`;
  const suffix = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0");

  return `RET-${stamp}-${time}-${suffix}`;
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

function resolveSalesLocation(
  membership: CurrentMembership,
  locationId?: string
): CurrentLocation {
  const sellingLocations = membership.locations.filter(
    (location) => location.type === "SELLING"
  );
  const location = locationId
    ? sellingLocations.find((candidate) => candidate.id === locationId)
    : membership.defaultLocation?.type === "SELLING"
      ? membership.defaultLocation
      : sellingLocations[0];

  if (!location) {
    throw new SalesError("FORBIDDEN", "No selling location is available for sales history.");
  }

  return location;
}

export async function getSalesWorkspaceData(
  membership: CurrentMembership,
  locationId?: string
): Promise<SalesWorkspaceData> {
  const location = resolveSalesLocation(membership, locationId);
  const sellingLocations = membership.locations.filter(
    (candidate) => candidate.type === "SELLING"
  );
  const prisma = getPrisma();
  const { start, end } = getManilaDayBounds();
  const activeSaleStatuses = [
    SaleStatus.COMPLETED,
    SaleStatus.PARTIALLY_REFUNDED,
    SaleStatus.REFUNDED,
  ];

  const baseTodayWhere = {
    organizationId: membership.organization.id,
    locationId: location.id,
    status: {
      in: activeSaleStatuses,
    },
    createdAt: {
      gte: start,
      lt: end,
    },
  };

  const [
    todaySales,
    todayPayments,
    todayReceiptsForCashiers,
    receipts,
    cashDrawerSessions,
  ] = await Promise.all([
      prisma.sale.aggregate({
        where: baseTodayWhere,
        _count: { _all: true },
        _sum: {
          grandTotal: true,
          grossProfit: true,
        },
      }),
      prisma.payment.findMany({
        where: {
          organizationId: membership.organization.id,
          status: PaymentStatus.PAID,
          sale: {
            locationId: location.id,
            createdAt: {
              gte: start,
              lt: end,
            },
            status: {
              in: activeSaleStatuses,
            },
          },
        },
        select: {
          method: true,
          amount: true,
        },
      }),
      prisma.sale.findMany({
        where: baseTodayWhere,
        select: {
          grandTotal: true,
          cashier: {
            select: {
              name: true,
            },
          },
        },
      }),
      prisma.sale.findMany({
        where: {
          organizationId: membership.organization.id,
          locationId: location.id,
        },
        select: {
          id: true,
          receiptNumber: true,
          status: true,
          subtotal: true,
          grandTotal: true,
          grossProfit: true,
          amountPaid: true,
          changeAmount: true,
          createdAt: true,
          customer: {
            select: {
              name: true,
            },
          },
          cashier: {
            select: {
              name: true,
            },
          },
          registerSession: {
            select: {
              status: true,
              register: {
                select: {
                  name: true,
                },
              },
            },
          },
          saleItems: {
            select: {
              id: true,
              inventoryItemId: true,
              productName: true,
              sku: true,
              quantity: true,
              unitPrice: true,
              total: true,
              stockBeforeSale: true,
              stockAfterSale: true,
            },
            orderBy: { createdAt: "asc" },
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
              processedBy: {
                select: {
                  name: true,
                },
              },
              returnItems: {
                select: {
                  inventoryItemId: true,
                  quantity: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
          payments: {
            select: {
              id: true,
              method: true,
              amount: true,
              referenceNo: true,
              changeAmount: true,
              status: true,
            },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.registerSession.findMany({
        where: {
          organizationId: membership.organization.id,
          locationId: location.id,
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
          _count: {
            select: {
              sales: true,
            },
          },
        },
        orderBy: {
          openedAt: "desc",
        },
        take: 12,
      }),
    ]);

  const todaySalesTotal = toNumber(todaySales._sum.grandTotal);
  const todayGrossProfit = toNumber(todaySales._sum.grossProfit);
  const receiptCount = todaySales._count._all;
  const averageReceipt = receiptCount > 0 ? todaySalesTotal / receiptCount : 0;
  const grossMargin =
    todaySalesTotal > 0 ? (todayGrossProfit / todaySalesTotal) * 100 : 0;
  const paymentTotals = new Map<PaymentMethodValue, number>();

  for (const payment of todayPayments) {
    paymentTotals.set(
      payment.method,
      (paymentTotals.get(payment.method) ?? 0) + toNumber(payment.amount)
    );
  }

  const totalPaymentAmount = [...paymentTotals.values()].reduce(
    (sum, amount) => sum + amount,
    0
  );
  const cashierTotals = new Map<string, { receipts: number; sales: number }>();

  for (const sale of todayReceiptsForCashiers) {
    const current = cashierTotals.get(sale.cashier.name) ?? {
      receipts: 0,
      sales: 0,
    };

    current.receipts += 1;
    current.sales += toNumber(sale.grandTotal);
    cashierTotals.set(sale.cashier.name, current);
  }

  const maxCashierSales = Math.max(
    ...[...cashierTotals.values()].map((cashier) => cashier.sales),
    1
  );

  return {
    location,
    locations: sellingLocations,
    role: membership.role,
    businessDate: dateFormatter.format(start),
    summaryLine: `${location.name} has ${receiptCount} completed receipts today across ${sellingLocations.length} selling locations you can access.`,
    metrics: [
      {
        label: "Today's sales",
        value: formatPhp(todaySalesTotal),
        detail: `${receiptCount} completed receipts`,
        icon: "sales",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Receipts",
        value: wholeNumberFormatter.format(receiptCount),
        detail: `Average ${formatPhp(averageReceipt)}`,
        icon: "receipts",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Average receipt",
        value: formatPhp(averageReceipt),
        detail: "For today's completed sales",
        icon: "average",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Gross profit",
        value: formatPhp(todayGrossProfit),
        detail: `${grossMargin.toFixed(1)}% margin`,
        icon: "profit",
        tone: "bg-chart-5/10 text-chart-5",
      },
    ],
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
    cashierActivity: [...cashierTotals.entries()]
      .map(([cashier, totals]) => ({
        cashier,
        receipts: totals.receipts,
        sales: formatPhp(totals.sales),
        share:
          totals.sales > 0
            ? Math.max(8, Math.round((totals.sales / maxCashierSales) * 100))
            : 0,
      }))
      .sort((left, right) => right.receipts - left.receipts),
    cashDrawerSessions: cashDrawerSessions.map((session) => {
      const openingCash = toNumber(session.openingCash);
      const expectedCash = toNumber(session.expectedCash);
      const countedCash =
        session.countedCash === null ? null : toNumber(session.countedCash);
      const cashDifference =
        session.cashDifference === null ? null : toNumber(session.cashDifference);
      const isBalanced =
        cashDifference !== null && Math.abs(cashDifference) < 0.01;

      return {
        id: session.id,
        register: session.register.name,
        status: session.status,
        statusLabel: formatStatus(session.status),
        lifecycleNote:
          session.status === "OPEN"
            ? "Drawer is still open"
            : isBalanced
              ? "Balanced at close"
              : `Variance ${formatPhp(cashDifference ?? 0)}`,
        openedBy: session.openedBy.name,
        closedBy: session.closedBy?.name ?? "Not closed",
        openedAt: receiptDateFormatter.format(session.openedAt),
        closedAt: session.reconciledAt
          ? receiptDateFormatter.format(session.reconciledAt)
          : "Open session",
        openingCash: formatPhp(openingCash),
        expectedCash: formatPhp(expectedCash),
        countedCash: countedCash === null ? "Not counted" : formatPhp(countedCash),
        cashDifference:
          cashDifference === null ? "Pending" : formatPhp(cashDifference),
        cashDifferenceValue: cashDifference,
        cashNet: formatPhp(expectedCash - openingCash),
        receiptCount: session._count.sales,
      };
    }),
    receipts: receipts.map((sale) => {
      const paymentLabels = [
        ...new Set(
          sale.payments.map((payment) => paymentMethodLabels[payment.method])
        ),
      ];
      const canVoid =
        sale.status === SaleStatus.COMPLETED &&
        sale.registerSession.status === "OPEN";
      const returnedByInventoryItemId = new Map<string, number>();

      for (const saleReturn of sale.returns) {
        for (const item of saleReturn.returnItems) {
          returnedByInventoryItemId.set(
            item.inventoryItemId,
            (returnedByInventoryItemId.get(item.inventoryItemId) ?? 0) +
              item.quantity
          );
        }
      }

      const saleItems = sale.saleItems.map((item) => {
        const returnedQuantity =
          returnedByInventoryItemId.get(item.id) ??
          returnedByInventoryItemId.get(item.inventoryItemId) ??
          0;
        const returnableQuantity = Math.max(0, item.quantity - returnedQuantity);

        return {
          id: item.id,
          name: item.productName,
          sku: item.sku,
          quantity: item.quantity,
          returnedQuantity,
          returnableQuantity,
          unitPrice: formatPhp(toNumber(item.unitPrice)),
          unitPriceValue: toNumber(item.unitPrice),
          total: formatPhp(toNumber(item.total)),
          stockBeforeSale: item.stockBeforeSale,
          stockAfterSale: item.stockAfterSale,
        };
      });
      const canReturn =
        (sale.status === SaleStatus.COMPLETED ||
          sale.status === SaleStatus.PARTIALLY_REFUNDED) &&
        sale.registerSession.status !== "OPEN" &&
        saleItems.some((item) => item.returnableQuantity > 0);

      return {
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        status: sale.status,
        statusLabel: formatStatus(sale.status),
        canVoid,
        canReturn,
        lifecycleNote: canVoid
          ? "Eligible for void"
          : canReturn
            ? "Eligible for return"
          : sale.status === SaleStatus.VOIDED
            ? "Voided before reconciliation"
            : formatStatus(sale.registerSession.status),
        customer: sale.customer?.name ?? "Walk-in sale",
        cashier: sale.cashier.name,
        register: sale.registerSession.register.name,
        registerSessionStatus: formatStatus(sale.registerSession.status),
        createdAt: receiptDateFormatter.format(sale.createdAt),
        createdTime: timeFormatter.format(sale.createdAt),
        subtotal: formatPhp(toNumber(sale.subtotal)),
        grandTotal: formatPhp(toNumber(sale.grandTotal)),
        grossProfit: formatPhp(toNumber(sale.grossProfit)),
        amountPaid: formatPhp(toNumber(sale.amountPaid)),
        change: formatPhp(toNumber(sale.changeAmount)),
        itemCount: sale.saleItems.reduce((sum, item) => sum + item.quantity, 0),
        paymentSummary:
          paymentLabels.length > 0 ? paymentLabels.join(" + ") : "No payment",
        payments: sale.payments.map((payment) => ({
          id: payment.id,
          method: payment.method,
          label: paymentMethodLabels[payment.method],
          amount: formatPhp(toNumber(payment.amount)),
          referenceNo: payment.referenceNo ?? "No reference",
          change: formatPhp(toNumber(payment.changeAmount)),
          status: formatStatus(payment.status),
        })),
        items: saleItems,
        returns: sale.returns.map((saleReturn) => ({
          id: saleReturn.id,
          returnNumber: saleReturn.returnNumber,
          reason: saleReturn.reason ?? "No reason",
          refundAmount: formatPhp(toNumber(saleReturn.refundAmount)),
          itemCount: saleReturn.returnItems.reduce(
            (sum, item) => sum + item.quantity,
            0
          ),
          processedBy: saleReturn.processedBy.name,
          createdAt: receiptDateFormatter.format(saleReturn.createdAt),
        })),
      };
    }),
  };
}

export async function processReturn(
  membership: CurrentMembership,
  input: ProcessReturnInput
) {
  const location = resolveSalesLocation(membership, input.locationId);
  const reason = input.reason.trim();

  if (reason.length < 3) {
    throw new SalesError("BAD_REQUEST", "Add a clear return reason.");
  }

  if (input.items.length === 0) {
    throw new SalesError("BAD_REQUEST", "Select at least one item to return.");
  }

  const seenSaleItemIds = new Set<string>();

  for (const item of input.items) {
    if (seenSaleItemIds.has(item.saleItemId)) {
      throw new SalesError("BAD_REQUEST", "Return contains duplicate sale items.");
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new SalesError("BAD_REQUEST", "Return quantities must be whole numbers.");
    }

    seenSaleItemIds.add(item.saleItemId);
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const sale = await tx.sale.findFirst({
        where: {
          id: input.saleId,
          organizationId: membership.organization.id,
          locationId: location.id,
        },
        select: {
          id: true,
          receiptNumber: true,
          status: true,
          customerId: true,
          registerSession: {
            select: {
              status: true,
            },
          },
          saleItems: {
            select: {
              id: true,
              productName: true,
              productId: true,
              inventoryItemId: true,
              quantity: true,
              unitPrice: true,
            },
          },
          returns: {
            where: {
              status: ReturnStatus.COMPLETED,
            },
            select: {
              returnItems: {
                select: {
                  inventoryItemId: true,
                  quantity: true,
                },
              },
            },
          },
        },
      });

      if (!sale) {
        throw new SalesError("NOT_FOUND", "Sale was not found at this location.");
      }

      if (
        sale.status !== SaleStatus.COMPLETED &&
        sale.status !== SaleStatus.PARTIALLY_REFUNDED
      ) {
        throw new SalesError(
          "CONFLICT",
          "Only completed or partially refunded sales can accept returns."
        );
      }

      if (sale.registerSession.status === "OPEN") {
        throw new SalesError(
          "CONFLICT",
          "Use a void before register reconciliation. Returns are for reconciled sales history."
        );
      }

      const saleItemById = new Map(sale.saleItems.map((item) => [item.id, item]));
      const returnedByInventoryItemId = new Map<string, number>();

      for (const saleReturn of sale.returns) {
        for (const item of saleReturn.returnItems) {
          returnedByInventoryItemId.set(
            item.inventoryItemId,
            (returnedByInventoryItemId.get(item.inventoryItemId) ?? 0) +
              item.quantity
          );
        }
      }

      const returnLines = input.items.map((inputItem) => {
        const saleItem = saleItemById.get(inputItem.saleItemId);

        if (!saleItem) {
          throw new SalesError("NOT_FOUND", "One or more return items were not found.");
        }

        const alreadyReturned =
          returnedByInventoryItemId.get(saleItem.inventoryItemId) ?? 0;
        const returnableQuantity = saleItem.quantity - alreadyReturned;

        if (inputItem.quantity > returnableQuantity) {
          throw new SalesError(
            "CONFLICT",
            `${saleItem.productName} has only ${returnableQuantity} returnable units.`
          );
        }

        const unitPriceCents = toCents(toNumber(saleItem.unitPrice));

        return {
          saleItem,
          quantity: inputItem.quantity,
          refundAmountCents: unitPriceCents * inputItem.quantity,
          unitPriceCents,
        };
      });
      const refundAmountCents = returnLines.reduce(
        (sum, line) => sum + line.refundAmountCents,
        0
      );
      const returnNumber = generateReturnNumber();

      const saleReturn = await tx.return.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          saleId: sale.id,
          customerId: sale.customerId,
          processedById: membership.user.id,
          returnNumber,
          reason,
          status: ReturnStatus.COMPLETED,
          refundAmount: money(refundAmountCents),
          returnItems: {
            create: returnLines.map((line) => ({
              productId: line.saleItem.productId,
              inventoryItemId: line.saleItem.inventoryItemId,
              quantity: line.quantity,
              unitPrice: money(line.unitPriceCents),
              refundAmount: money(line.refundAmountCents),
              reason,
            })),
          },
        },
        select: {
          id: true,
          returnNumber: true,
        },
      });

      for (const line of returnLines) {
        const inventoryItem = await tx.inventoryItem.findFirst({
          where: {
            id: line.saleItem.inventoryItemId,
            organizationId: membership.organization.id,
            locationId: location.id,
          },
          select: {
            id: true,
            quantity: true,
          },
        });

        if (!inventoryItem) {
          throw new SalesError(
            "NOT_FOUND",
            `${line.saleItem.productName} inventory was not found.`
          );
        }

        const afterQuantity = inventoryItem.quantity + line.quantity;
        const updatedInventory = await tx.inventoryItem.updateMany({
          where: {
            id: inventoryItem.id,
            quantity: inventoryItem.quantity,
          },
          data: {
            quantity: {
              increment: line.quantity,
            },
          },
        });

        if (updatedInventory.count !== 1) {
          throw new SalesError(
            "CONFLICT",
            `${line.saleItem.productName} stock changed before the return was saved.`
          );
        }

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: location.id,
            inventoryItemId: line.saleItem.inventoryItemId,
            productId: line.saleItem.productId,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.RETURN,
            quantity: line.quantity,
            beforeQuantity: inventoryItem.quantity,
            afterQuantity,
            reason,
            referenceId: saleReturn.id,
            referenceNo: saleReturn.returnNumber,
          },
        });
      }

      const returnedAfterThis = new Map(returnedByInventoryItemId);

      for (const line of returnLines) {
        returnedAfterThis.set(
          line.saleItem.inventoryItemId,
          (returnedAfterThis.get(line.saleItem.inventoryItemId) ?? 0) +
            line.quantity
        );
      }

      const allUnitsReturned = sale.saleItems.every((item) => {
        const returnedQuantity = returnedAfterThis.get(item.inventoryItemId) ?? 0;

        return returnedQuantity >= item.quantity;
      });
      const nextStatus = allUnitsReturned
        ? SaleStatus.REFUNDED
        : SaleStatus.PARTIALLY_REFUNDED;

      await tx.sale.update({
        where: {
          id: sale.id,
        },
        data: {
          status: nextStatus,
        },
      });

      if (nextStatus === SaleStatus.REFUNDED) {
        await tx.payment.updateMany({
          where: {
            saleId: sale.id,
          },
          data: {
            status: PaymentStatus.REFUNDED,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "RETURN",
          entity: "Return",
          entityId: saleReturn.id,
          description: `Processed ${saleReturn.returnNumber} for ${sale.receiptNumber}.`,
          metadata: {
            reason,
            receiptNumber: sale.receiptNumber,
            returnNumber: saleReturn.returnNumber,
            refundAmount: money(refundAmountCents),
            locationId: location.id,
          },
        },
      });

      return {
        id: saleReturn.id,
        returnNumber: saleReturn.returnNumber,
        receiptNumber: sale.receiptNumber,
        refundAmount: formatPhp(refundAmountCents / 100),
        returnedUnits: returnLines.reduce((sum, line) => sum + line.quantity, 0),
        saleStatus: formatStatus(nextStatus),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}

export async function voidSale(
  membership: CurrentMembership,
  input: VoidSaleInput
) {
  const location = resolveSalesLocation(membership, input.locationId);
  const reason = input.reason.trim();

  if (reason.length < 3) {
    throw new SalesError("BAD_REQUEST", "Add a clear void reason.");
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const sale = await tx.sale.findFirst({
        where: {
          id: input.saleId,
          organizationId: membership.organization.id,
          locationId: location.id,
        },
        select: {
          id: true,
          receiptNumber: true,
          status: true,
          notes: true,
          registerSession: {
            select: {
              id: true,
              status: true,
            },
          },
          saleItems: {
            select: {
              productName: true,
              productId: true,
              inventoryItemId: true,
              quantity: true,
            },
          },
          payments: {
            select: {
              method: true,
              amount: true,
              changeAmount: true,
            },
          },
        },
      });

      if (!sale) {
        throw new SalesError("NOT_FOUND", "Sale was not found at this location.");
      }

      if (sale.status !== SaleStatus.COMPLETED) {
        throw new SalesError("CONFLICT", "Only completed sales can be voided.");
      }

      if (sale.registerSession.status !== "OPEN") {
        throw new SalesError(
          "CONFLICT",
          "Sales can only be voided before register reconciliation."
        );
      }

      for (const item of sale.saleItems) {
        const inventoryItem = await tx.inventoryItem.findFirst({
          where: {
            id: item.inventoryItemId,
            organizationId: membership.organization.id,
            locationId: location.id,
          },
          select: {
            id: true,
            quantity: true,
          },
        });

        if (!inventoryItem) {
          throw new SalesError(
            "NOT_FOUND",
            `${item.productName} inventory was not found.`
          );
        }

        const afterQuantity = inventoryItem.quantity + item.quantity;
        const updatedInventory = await tx.inventoryItem.updateMany({
          where: {
            id: inventoryItem.id,
            quantity: inventoryItem.quantity,
          },
          data: {
            quantity: {
              increment: item.quantity,
            },
          },
        });

        if (updatedInventory.count !== 1) {
          throw new SalesError(
            "CONFLICT",
            `${item.productName} stock changed before the void was saved.`
          );
        }

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: location.id,
            inventoryItemId: item.inventoryItemId,
            productId: item.productId,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.VOID,
            quantity: item.quantity,
            beforeQuantity: inventoryItem.quantity,
            afterQuantity,
            reason,
            referenceId: sale.id,
            referenceNo: sale.receiptNumber,
          },
        });
      }

      const updatedSale = await tx.sale.updateMany({
        where: {
          id: sale.id,
          status: SaleStatus.COMPLETED,
        },
        data: {
          status: SaleStatus.VOIDED,
          voidedAt: new Date(),
          notes: sale.notes ? `${sale.notes}\nVoid: ${reason}` : `Void: ${reason}`,
        },
      });

      if (updatedSale.count !== 1) {
        throw new SalesError("CONFLICT", "Sale status changed before the void was saved.");
      }

      await tx.payment.updateMany({
        where: {
          saleId: sale.id,
        },
        data: {
          status: PaymentStatus.REFUNDED,
        },
      });

      const cashNetCents = sale.payments
        .filter((payment) => payment.method === PaymentMethod.CASH)
        .reduce(
          (sum, payment) =>
            sum +
            toCents(toNumber(payment.amount)) -
            toCents(toNumber(payment.changeAmount)),
          0
        );

      if (cashNetCents > 0) {
        await tx.registerSession.update({
          where: {
            id: sale.registerSession.id,
          },
          data: {
            expectedCash: {
              decrement: new Prisma.Decimal(money(cashNetCents)),
            },
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "VOID",
          entity: "Sale",
          entityId: sale.id,
          description: `Voided ${sale.receiptNumber}.`,
          metadata: {
            reason,
            receiptNumber: sale.receiptNumber,
            locationId: location.id,
          },
        },
      });

      return {
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        restoredLines: sale.saleItems.length,
        cashAdjusted: formatPhp(cashNetCents / 100),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}
