import "server-only";

import {
  InventoryMovementType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProductStatus,
  RegisterSessionStatus,
  SaleStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type { CurrentLocation, CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

type PosErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";

export class PosError extends Error {
  constructor(
    readonly code: PosErrorCode,
    message: string
  ) {
    super(message);
    this.name = "PosError";
  }
}

export type SaleWorkspaceProduct = {
  inventoryItemId: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string | null;
  brand: string | null;
  stock: number;
  reorderLevel: number;
  price: string;
  priceValue: number;
};

export type SaleWorkspaceRegister = {
  id: string;
  name: string;
  code: string;
  activeSession: {
    id: string;
    openedBy: string;
    expectedCash: string;
    expectedCashValue: number;
    openingCash: string;
    openingCashValue: number;
    openedAt: string;
  } | null;
};

export type SaleWorkspaceCustomer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  customerType: string;
  loyaltyPoints: number;
  contactLine: string;
};

export type SaleWorkspaceData = {
  location: CurrentLocation;
  role: MembershipRole;
  products: SaleWorkspaceProduct[];
  registers: SaleWorkspaceRegister[];
  customers: SaleWorkspaceCustomer[];
  paymentMethods: {
    method: PaymentMethodValue;
    label: string;
  }[];
};

export type OpenRegisterInput = {
  locationId?: string;
  registerId: string;
  openingCash: number;
};

export type CloseRegisterInput = {
  locationId?: string;
  registerSessionId: string;
  countedCash: number;
};

export type CompleteSaleInput = {
  locationId?: string;
  registerSessionId: string;
  customerId?: string | null;
  payment: {
    method: PaymentMethodValue;
    amount: number;
    referenceNo?: string | null;
  };
  items: {
    inventoryItemId: string;
    quantity: number;
  }[];
};

const paymentMethodLabels: Record<PaymentMethodValue, string> = {
  [PaymentMethod.CASH]: "Cash",
  [PaymentMethod.GCASH]: "GCash",
  [PaymentMethod.MAYA]: "Maya",
  [PaymentMethod.CARD]: "Card",
  [PaymentMethod.BANK_TRANSFER]: "Bank transfer",
};

const moneyFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

function formatPhp(value: number) {
  return `PHP ${moneyFormatter.format(value)}`;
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

function toCents(value: number) {
  return Math.round(value * 100);
}

function money(cents: number) {
  return (cents / 100).toFixed(2);
}

function resolveLocation(
  membership: CurrentMembership,
  locationId?: string
): CurrentLocation {
  const location = locationId
    ? membership.locations.find((candidate) => candidate.id === locationId)
    : membership.defaultLocation ?? membership.locations[0];

  if (!location) {
    throw new PosError("FORBIDDEN", "No active location is available.");
  }

  if (location.type === "STOCK_ONLY") {
    throw new PosError("FORBIDDEN", "Sales can only be created at selling locations.");
  }

  return location;
}

function generateReceiptNumber(now = new Date()) {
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

  return `R-${stamp}-${time}-${suffix}`;
}

export async function getSaleWorkspaceData(
  membership: CurrentMembership,
  locationId?: string
): Promise<SaleWorkspaceData> {
  const location = resolveLocation(membership, locationId);
  const prisma = getPrisma();

  const [inventoryItems, registers, customers] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: location.id,
        product: {
          status: ProductStatus.ACTIVE,
        },
      },
      select: {
        id: true,
        quantity: true,
        reorderLevel: true,
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            barcode: true,
            sellingPrice: true,
            category: {
              select: {
                name: true,
              },
            },
            brand: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ product: { name: "asc" } }],
    }),
    prisma.register.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: location.id,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        code: true,
        sessions: {
          where: {
            status: RegisterSessionStatus.OPEN,
          },
          select: {
            id: true,
            openingCash: true,
            expectedCash: true,
            openedAt: true,
            openedBy: {
              select: {
                name: true,
              },
            },
          },
          orderBy: {
            openedAt: "desc",
          },
          take: 1,
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.customer.findMany({
      where: {
        organizationId: membership.organization.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        customerType: true,
        loyaltyPoints: true,
      },
      orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
      take: 50,
    }),
  ]);

  return {
    location,
    role: membership.role,
    products: inventoryItems.map((item) => {
      const priceValue = toNumber(item.product.sellingPrice);

      return {
        inventoryItemId: item.id,
        productId: item.product.id,
        name: item.product.name,
        sku: item.product.sku,
        barcode: item.product.barcode,
        category: item.product.category?.name ?? null,
        brand: item.product.brand?.name ?? null,
        stock: item.quantity,
        reorderLevel: item.reorderLevel,
        price: formatPhp(priceValue),
        priceValue,
      };
    }),
    registers: registers.map((register) => {
      const activeSession = register.sessions[0];
      const openingCashValue = toNumber(activeSession?.openingCash);
      const expectedCashValue = toNumber(activeSession?.expectedCash);

      return {
        id: register.id,
        name: register.name,
        code: register.code,
        activeSession: activeSession
          ? {
              id: activeSession.id,
              openedBy: activeSession.openedBy.name,
              expectedCash: formatPhp(expectedCashValue),
              expectedCashValue,
              openingCash: formatPhp(openingCashValue),
              openingCashValue,
              openedAt: activeSession.openedAt.toISOString(),
            }
          : null,
      };
    }),
    customers: customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      customerType: customer.customerType,
      loyaltyPoints: customer.loyaltyPoints,
      contactLine:
        [customer.email, customer.phone].filter(Boolean).join(" / ") ||
        "No contact saved",
    })),
    paymentMethods: Object.values(PaymentMethod).map((method) => ({
      method,
      label: paymentMethodLabels[method],
    })),
  };
}

export async function closeRegisterSession(
  membership: CurrentMembership,
  input: CloseRegisterInput
) {
  const location = resolveLocation(membership, input.locationId);

  if (input.countedCash < 0) {
    throw new PosError("BAD_REQUEST", "Counted cash cannot be negative.");
  }

  const prisma = getPrisma();
  const session = await prisma.registerSession.findFirst({
    where: {
      id: input.registerSessionId,
      organizationId: membership.organization.id,
      locationId: location.id,
      status: RegisterSessionStatus.OPEN,
    },
    select: {
      id: true,
      expectedCash: true,
      register: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!session) {
    throw new PosError("NOT_FOUND", "Open register session was not found.");
  }

  const countedCashCents = toCents(input.countedCash);
  const expectedCashCents = toCents(toNumber(session.expectedCash));
  const cashDifferenceCents = countedCashCents - expectedCashCents;
  const closedSession = await prisma.registerSession.update({
    where: { id: session.id },
    data: {
      countedCash: money(countedCashCents),
      cashDifference: money(cashDifferenceCents),
      closedById: membership.user.id,
      status: RegisterSessionStatus.RECONCILED,
      reconciledAt: new Date(),
    },
    select: {
      id: true,
      countedCash: true,
      cashDifference: true,
      expectedCash: true,
      reconciledAt: true,
    },
  });

  return {
    id: closedSession.id,
    registerName: session.register.name,
    expectedCash: formatPhp(toNumber(closedSession.expectedCash)),
    countedCash: formatPhp(toNumber(closedSession.countedCash)),
    cashDifference: formatPhp(toNumber(closedSession.cashDifference)),
    reconciledAt: closedSession.reconciledAt?.toISOString() ?? null,
  };
}

export async function openRegisterSession(
  membership: CurrentMembership,
  input: OpenRegisterInput
) {
  const location = resolveLocation(membership, input.locationId);

  if (input.openingCash < 0) {
    throw new PosError("BAD_REQUEST", "Opening cash cannot be negative.");
  }

  const prisma = getPrisma();
  const register = await prisma.register.findFirst({
    where: {
      id: input.registerId,
      organizationId: membership.organization.id,
      locationId: location.id,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!register) {
    throw new PosError("NOT_FOUND", "Register was not found for this location.");
  }

  const existingSession = await prisma.registerSession.findFirst({
    where: {
      registerId: register.id,
      status: RegisterSessionStatus.OPEN,
    },
    select: {
      id: true,
      expectedCash: true,
      openedAt: true,
    },
    orderBy: { openedAt: "desc" },
  });

  if (existingSession) {
    return {
      id: existingSession.id,
      registerId: register.id,
      registerName: register.name,
      expectedCash: formatPhp(toNumber(existingSession.expectedCash)),
      openedAt: existingSession.openedAt.toISOString(),
      reused: true,
    };
  }

  const openingCash = money(toCents(input.openingCash));
  const session = await prisma.registerSession.create({
    data: {
      organizationId: membership.organization.id,
      locationId: location.id,
      registerId: register.id,
      openedById: membership.user.id,
      openingCash,
      expectedCash: openingCash,
      status: RegisterSessionStatus.OPEN,
    },
    select: {
      id: true,
      expectedCash: true,
      openedAt: true,
    },
  });

  return {
    id: session.id,
    registerId: register.id,
    registerName: register.name,
    expectedCash: formatPhp(toNumber(session.expectedCash)),
    openedAt: session.openedAt.toISOString(),
    reused: false,
  };
}

export async function completeSale(
  membership: CurrentMembership,
  input: CompleteSaleInput
) {
  const location = resolveLocation(membership, input.locationId);

  if (input.items.length === 0) {
    throw new PosError("BAD_REQUEST", "Add at least one item before checkout.");
  }

  const duplicateItemIds = new Set<string>();
  const seenItemIds = new Set<string>();

  for (const item of input.items) {
    if (seenItemIds.has(item.inventoryItemId)) {
      duplicateItemIds.add(item.inventoryItemId);
    }

    seenItemIds.add(item.inventoryItemId);

    if (item.quantity < 1) {
      throw new PosError("BAD_REQUEST", "Cart quantities must be at least 1.");
    }
  }

  if (duplicateItemIds.size > 0) {
    throw new PosError("BAD_REQUEST", "Cart contains duplicate inventory items.");
  }

  const paymentAmountCents = toCents(input.payment.amount);

  if (paymentAmountCents < 1) {
    throw new PosError("BAD_REQUEST", "Payment amount must be greater than zero.");
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const registerSession = await tx.registerSession.findFirst({
        where: {
          id: input.registerSessionId,
          organizationId: membership.organization.id,
          locationId: location.id,
          status: RegisterSessionStatus.OPEN,
        },
        select: {
          id: true,
          expectedCash: true,
          register: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!registerSession) {
        throw new PosError("CONFLICT", "Open a register before completing a sale.");
      }

      const customer = input.customerId
        ? await tx.customer.findFirst({
            where: {
              id: input.customerId,
              organizationId: membership.organization.id,
            },
            select: {
              id: true,
              name: true,
            },
          })
        : null;

      if (input.customerId && !customer) {
        throw new PosError("NOT_FOUND", "Customer was not found.");
      }

      const inventoryItems = await tx.inventoryItem.findMany({
        where: {
          id: { in: input.items.map((item) => item.inventoryItemId) },
          organizationId: membership.organization.id,
          locationId: location.id,
          product: {
            status: ProductStatus.ACTIVE,
          },
        },
        select: {
          id: true,
          quantity: true,
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              barcode: true,
              costPrice: true,
              sellingPrice: true,
            },
          },
        },
      });

      if (inventoryItems.length !== input.items.length) {
        throw new PosError("NOT_FOUND", "One or more cart items are unavailable.");
      }

      const inventoryById = new Map(inventoryItems.map((item) => [item.id, item]));
      const saleItems = input.items.map((cartItem) => {
        const inventoryItem = inventoryById.get(cartItem.inventoryItemId);

        if (!inventoryItem) {
          throw new PosError("NOT_FOUND", "Cart item was not found.");
        }

        if (inventoryItem.quantity < cartItem.quantity) {
          throw new PosError(
            "CONFLICT",
            `${inventoryItem.product.name} has only ${inventoryItem.quantity} left.`
          );
        }

        const unitPriceCents = toCents(toNumber(inventoryItem.product.sellingPrice));
        const unitCostCents = toCents(toNumber(inventoryItem.product.costPrice));
        const grossAmountCents = unitPriceCents * cartItem.quantity;
        const totalCostCents = unitCostCents * cartItem.quantity;
        const stockAfterSale = inventoryItem.quantity - cartItem.quantity;

        return {
          inventoryItem,
          quantity: cartItem.quantity,
          grossAmountCents,
          totalCostCents,
          data: {
            productId: inventoryItem.product.id,
            inventoryItemId: inventoryItem.id,
            productName: inventoryItem.product.name,
            sku: inventoryItem.product.sku,
            barcode: inventoryItem.product.barcode,
            quantity: cartItem.quantity,
            costPrice: money(unitCostCents),
            sellingPrice: money(unitPriceCents),
            unitPrice: money(unitPriceCents),
            grossAmount: money(grossAmountCents),
            netAmount: money(grossAmountCents),
            total: money(grossAmountCents),
            stockBeforeSale: inventoryItem.quantity,
            stockAfterSale,
          },
        };
      });

      const subtotalCents = saleItems.reduce(
        (sum, item) => sum + item.grossAmountCents,
        0
      );
      const totalCostCents = saleItems.reduce(
        (sum, item) => sum + item.totalCostCents,
        0
      );

      if (paymentAmountCents < subtotalCents) {
        throw new PosError("BAD_REQUEST", "Payment amount is below the sale total.");
      }

      const changeAmountCents = Math.max(0, paymentAmountCents - subtotalCents);
      const receiptNumber = generateReceiptNumber();

      const sale = await tx.sale.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          registerSessionId: registerSession.id,
          receiptNumber,
          subtotal: money(subtotalCents),
          grandTotal: money(subtotalCents),
          totalCost: money(totalCostCents),
          grossProfit: money(subtotalCents - totalCostCents),
          amountPaid: money(paymentAmountCents),
          changeAmount: money(changeAmountCents),
          status: SaleStatus.COMPLETED,
          cashierId: membership.user.id,
          customerId: customer?.id,
          saleItems: {
            create: saleItems.map((item) => item.data),
          },
          payments: {
            create: {
              organizationId: membership.organization.id,
              method: input.payment.method,
              amount: money(paymentAmountCents),
              referenceNo: input.payment.referenceNo?.trim() || undefined,
              changeAmount: money(changeAmountCents),
              status: PaymentStatus.PAID,
            },
          },
        },
        select: {
          id: true,
          receiptNumber: true,
          grandTotal: true,
          changeAmount: true,
        },
      });

      for (const item of saleItems) {
        const updated = await tx.inventoryItem.updateMany({
          where: {
            id: item.inventoryItem.id,
            quantity: {
              gte: item.quantity,
            },
          },
          data: {
            quantity: {
              decrement: item.quantity,
            },
          },
        });

        if (updated.count !== 1) {
          throw new PosError(
            "CONFLICT",
            `${item.inventoryItem.product.name} stock changed before checkout.`
          );
        }

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: location.id,
            inventoryItemId: item.inventoryItem.id,
            productId: item.inventoryItem.product.id,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.SALE,
            quantity: -item.quantity,
            beforeQuantity: item.inventoryItem.quantity,
            afterQuantity: item.inventoryItem.quantity - item.quantity,
            referenceId: sale.id,
            referenceNo: sale.receiptNumber,
          },
        });
      }

      if (input.payment.method === PaymentMethod.CASH) {
        await tx.registerSession.update({
          where: { id: registerSession.id },
          data: {
            expectedCash: {
              increment: new Prisma.Decimal(money(subtotalCents)),
            },
          },
        });
      }

      const loyaltyPointsEarned = customer ? Math.floor(subtotalCents / 10000) : 0;

      if (customer && loyaltyPointsEarned > 0) {
        await tx.customer.update({
          where: {
            id: customer.id,
          },
          data: {
            loyaltyPoints: {
              increment: loyaltyPointsEarned,
            },
          },
        });
      }

      return {
        id: sale.id,
        locationId: location.id,
        receiptNumber: sale.receiptNumber,
        total: formatPhp(toNumber(sale.grandTotal)),
        change: formatPhp(toNumber(sale.changeAmount)),
        customerName: customer?.name ?? null,
        loyaltyPointsEarned,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}
