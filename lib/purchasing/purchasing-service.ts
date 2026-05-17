import "server-only";

import {
  InventoryMovementType,
  Prisma,
  ProductStatus,
  PurchaseOrderStatus,
  ReceivingStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type {
  CurrentLocation,
  CurrentMembership,
} from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type PurchasingErrorCode =
  | "BAD_REQUEST"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT";
type PurchaseOrderStatusValue =
  (typeof PurchaseOrderStatus)[keyof typeof PurchaseOrderStatus];
type ReceivingStatusValue =
  (typeof ReceivingStatus)[keyof typeof ReceivingStatus];

export class PurchasingError extends Error {
  constructor(
    readonly code: PurchasingErrorCode,
    message: string
  ) {
    super(message);
    this.name = "PurchasingError";
  }
}

export type PurchasingWorkspaceMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "orders" | "units" | "value" | "received";
  tone: string;
};

export type PurchasingOrderLine = {
  id: string;
  productId: string;
  name: string;
  sku: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityRemaining: number;
  unitCost: string;
  unitCostValue: number;
  total: string;
  receivedShare: number;
};

export type PurchasingOrder = {
  id: string;
  poNumber: string;
  status: PurchaseOrderStatusValue;
  statusLabel: string;
  supplier: string;
  supplierContact: string;
  locationName: string;
  buyer: string;
  createdAt: string;
  orderedAt: string;
  subtotal: string;
  grandTotal: string;
  itemCount: number;
  unitsOrdered: number;
  unitsReceived: number;
  unitsRemaining: number;
  remainingValue: string;
  canReceive: boolean;
  lifecycleNote: string;
  lines: PurchasingOrderLine[];
};

export type PurchasingSupplierPressure = {
  supplier: string;
  openOrders: number;
  unitsRemaining: number;
  valueRemaining: string;
  share: number;
};

export type PurchasingRecentReceiving = {
  id: string;
  receivingNumber: string;
  poNumber: string;
  supplier: string;
  status: ReceivingStatusValue;
  statusLabel: string;
  receivedBy: string;
  receivedAt: string;
  itemCount: number;
  unitsReceived: number;
  totalValue: string;
  notes: string;
};

export type PurchasingSupplierOption = {
  id: string;
  name: string;
  contactLine: string;
};

export type PurchasingProductOption = {
  id: string;
  name: string;
  sku: string;
  supplierId: string | null;
  supplier: string;
  currentStock: number;
  costPrice: string;
  costPriceValue: number;
};

export type PurchasingWorkspaceData = {
  location: CurrentLocation;
  locations: CurrentLocation[];
  role: MembershipRole;
  summaryLine: string;
  metrics: PurchasingWorkspaceMetric[];
  suppliers: PurchasingSupplierOption[];
  products: PurchasingProductOption[];
  purchaseOrders: PurchasingOrder[];
  supplierPressure: PurchasingSupplierPressure[];
  recentReceivings: PurchasingRecentReceiving[];
};

export type CreateSupplierInput = {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
};

export type CreatePurchaseOrderInput = {
  locationId?: string;
  supplierId: string;
  items: {
    productId: string;
    quantityOrdered: number;
    unitCost: number;
  }[];
};

export type PostReceivingInput = {
  locationId?: string;
  purchaseOrderId: string;
  notes?: string | null;
  items: {
    purchaseOrderItemId: string;
    quantityReceived: number;
  }[];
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

function toCents(value: number) {
  return Math.round(value * 100);
}

function money(cents: number) {
  return (cents / 100).toFixed(2);
}

function normalizeNullableText(value: string | null | undefined) {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function generateReceivingNumber(now = new Date()) {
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

  return `RCV-${stamp}-${time}-${suffix}`;
}

function generatePoNumber(now = new Date()) {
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

  return `PO-${stamp}-${time}-${suffix}`;
}

function resolveReceivingLocation(
  membership: CurrentMembership,
  locationId?: string
): CurrentLocation {
  const location = locationId
    ? membership.locations.find((candidate) => candidate.id === locationId)
    : membership.locations.find((candidate) => candidate.type === "STOCK_ONLY") ??
      membership.defaultLocation ??
      membership.locations[0];

  if (!location) {
    throw new PurchasingError("FORBIDDEN", "No active receiving location is available.");
  }

  return location;
}

function getOrderLifecycleNote(
  status: PurchaseOrderStatusValue,
  canReceive: boolean,
  unitsRemaining: number
) {
  if (canReceive) {
    return `${unitsRemaining} units still expected from supplier.`;
  }

  if (status === PurchaseOrderStatus.DRAFT) {
    return "Order must be placed before stock can be received.";
  }

  if (status === PurchaseOrderStatus.RECEIVED) {
    return "All ordered units have been received.";
  }

  if (status === PurchaseOrderStatus.CANCELLED) {
    return "Cancelled purchase orders cannot be received.";
  }

  return "No receiving action is currently available.";
}

export async function getPurchasingWorkspaceData(
  membership: CurrentMembership,
  locationId?: string
): Promise<PurchasingWorkspaceData> {
  const location = resolveReceivingLocation(membership, locationId);
  const prisma = getPrisma();

  const [purchaseOrders, recentReceivings, supplierOptions, products] =
    await Promise.all([
    prisma.purchaseOrder.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: location.id,
      },
      select: {
        id: true,
        poNumber: true,
        status: true,
        subtotal: true,
        grandTotal: true,
        orderedAt: true,
        createdAt: true,
        supplier: {
          select: {
            name: true,
            contactName: true,
            phone: true,
          },
        },
        user: {
          select: {
            name: true,
          },
        },
        location: {
          select: {
            name: true,
          },
        },
        items: {
          select: {
            id: true,
            quantityOrdered: true,
            quantityReceived: true,
            unitCost: true,
            total: true,
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 24,
    }),
    prisma.receiving.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: location.id,
      },
      select: {
        id: true,
        receivingNumber: true,
        status: true,
        notes: true,
        receivedAt: true,
        receivedBy: {
          select: {
            name: true,
          },
        },
        purchaseOrder: {
          select: {
            poNumber: true,
            supplier: {
              select: {
                name: true,
              },
            },
          },
        },
        items: {
          select: {
            quantityReceived: true,
            total: true,
          },
        },
      },
      orderBy: { receivedAt: "desc" },
      take: 8,
    }),
    prisma.supplier.findMany({
      where: {
        organizationId: membership.organization.id,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        contactName: true,
        phone: true,
        email: true,
      },
      orderBy: { name: "asc" },
      take: 40,
    }),
    prisma.product.findMany({
      where: {
        organizationId: membership.organization.id,
        status: ProductStatus.ACTIVE,
      },
      select: {
        id: true,
        name: true,
        sku: true,
        costPrice: true,
        supplierId: true,
        supplier: {
          select: {
            name: true,
          },
        },
        inventoryItems: {
          where: {
            locationId: location.id,
          },
          select: {
            quantity: true,
          },
          take: 1,
        },
      },
      orderBy: [{ name: "asc" }],
      take: 120,
    }),
    ]);

  const orders = purchaseOrders.map((order) => {
    const lines = order.items.map((item) => {
      const quantityRemaining = Math.max(
        0,
        item.quantityOrdered - item.quantityReceived
      );
      const unitCostValue = toNumber(item.unitCost);
      const receivedShare =
        item.quantityOrdered > 0
          ? Math.round((item.quantityReceived / item.quantityOrdered) * 100)
          : 0;

      return {
        id: item.id,
        productId: item.product.id,
        name: item.product.name,
        sku: item.product.sku,
        quantityOrdered: item.quantityOrdered,
        quantityReceived: item.quantityReceived,
        quantityRemaining,
        unitCost: formatPhp(unitCostValue),
        unitCostValue,
        total: formatPhp(toNumber(item.total)),
        receivedShare: Math.min(100, Math.max(0, receivedShare)),
      };
    });

    const unitsOrdered = lines.reduce(
      (sum, line) => sum + line.quantityOrdered,
      0
    );
    const unitsReceived = lines.reduce(
      (sum, line) => sum + line.quantityReceived,
      0
    );
    const unitsRemaining = lines.reduce(
      (sum, line) => sum + line.quantityRemaining,
      0
    );
    const remainingValue = lines.reduce(
      (sum, line) => sum + line.quantityRemaining * line.unitCostValue,
      0
    );
    const canReceive =
      (order.status === PurchaseOrderStatus.ORDERED ||
        order.status === PurchaseOrderStatus.PARTIALLY_RECEIVED) &&
      unitsRemaining > 0;

    return {
      id: order.id,
      poNumber: order.poNumber,
      status: order.status,
      statusLabel: formatStatus(order.status),
      supplier: order.supplier.name,
      supplierContact:
        order.supplier.contactName ?? order.supplier.phone ?? "Supplier desk",
      locationName: order.location.name,
      buyer: order.user.name,
      createdAt: dateFormatter.format(order.createdAt),
      orderedAt: order.orderedAt
        ? dateFormatter.format(order.orderedAt)
        : "Not ordered",
      subtotal: formatPhp(toNumber(order.subtotal)),
      grandTotal: formatPhp(toNumber(order.grandTotal)),
      itemCount: lines.length,
      unitsOrdered,
      unitsReceived,
      unitsRemaining,
      remainingValue: formatPhp(remainingValue),
      canReceive,
      lifecycleNote: getOrderLifecycleNote(
        order.status,
        canReceive,
        unitsRemaining
      ),
      lines,
    };
  });

  const openOrders = orders.filter(
    (order) =>
      order.status === PurchaseOrderStatus.ORDERED ||
      order.status === PurchaseOrderStatus.PARTIALLY_RECEIVED
  );
  const inboundUnits = openOrders.reduce(
    (sum, order) => sum + order.unitsRemaining,
    0
  );
  const inboundValue = openOrders.reduce(
    (sum, order) =>
      sum +
      order.lines.reduce(
        (lineSum, line) => lineSum + line.quantityRemaining * line.unitCostValue,
        0
      ),
    0
  );
  const postedUnits = recentReceivings.reduce(
    (sum, receiving) =>
      sum +
      receiving.items.reduce(
        (itemSum, item) => itemSum + item.quantityReceived,
        0
      ),
    0
  );

  const suppliers = new Map<
    string,
    { openOrders: Set<string>; unitsRemaining: number; valueRemaining: number }
  >();

  for (const order of openOrders) {
    const current = suppliers.get(order.supplier) ?? {
      openOrders: new Set<string>(),
      unitsRemaining: 0,
      valueRemaining: 0,
    };

    current.openOrders.add(order.id);
    current.unitsRemaining += order.unitsRemaining;
    current.valueRemaining += order.lines.reduce(
      (sum, line) => sum + line.quantityRemaining * line.unitCostValue,
      0
    );
    suppliers.set(order.supplier, current);
  }

  const maxSupplierUnits = Math.max(
    ...[...suppliers.values()].map((supplier) => supplier.unitsRemaining),
    1
  );

  return {
    location,
    locations: membership.locations,
    role: membership.role,
    summaryLine: `${location.name} has ${openOrders.length} open purchase orders and ${wholeNumberFormatter.format(inboundUnits)} inbound units.`,
    metrics: [
      {
        label: "Open POs",
        value: wholeNumberFormatter.format(openOrders.length),
        detail: "Ordered or partially received",
        icon: "orders",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Inbound units",
        value: wholeNumberFormatter.format(inboundUnits),
        detail: "Remaining ordered quantity",
        icon: "units",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Inbound cost",
        value: formatPhp(inboundValue),
        detail: "Expected landed stock value",
        icon: "value",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Recent receipts",
        value: wholeNumberFormatter.format(postedUnits),
        detail: `${recentReceivings.length} posted receiving records`,
        icon: "received",
        tone: "bg-chart-4/10 text-chart-4",
      },
    ],
    suppliers: supplierOptions.map((supplier) => ({
      id: supplier.id,
      name: supplier.name,
      contactLine:
        [supplier.contactName, supplier.phone, supplier.email]
          .filter(Boolean)
          .join(" / ") || "Supplier desk",
    })),
    products: products.map((product) => {
      const costPriceValue = toNumber(product.costPrice);

      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        supplierId: product.supplierId,
        supplier: product.supplier?.name ?? "Unassigned supplier",
        currentStock: product.inventoryItems[0]?.quantity ?? 0,
        costPrice: formatPhp(costPriceValue),
        costPriceValue,
      };
    }),
    purchaseOrders: orders,
    supplierPressure: [...suppliers.entries()]
      .map(([supplier, pressure]) => ({
        supplier,
        openOrders: pressure.openOrders.size,
        unitsRemaining: pressure.unitsRemaining,
        valueRemaining: formatPhp(pressure.valueRemaining),
        share:
          pressure.unitsRemaining > 0
            ? Math.max(
                8,
                Math.round((pressure.unitsRemaining / maxSupplierUnits) * 100)
              )
            : 0,
      }))
      .sort(
        (left, right) =>
          right.unitsRemaining - left.unitsRemaining ||
          right.openOrders - left.openOrders
      )
      .slice(0, 6),
    recentReceivings: recentReceivings.map((receiving) => {
      const totalValue = receiving.items.reduce(
        (sum, item) => sum + toNumber(item.total),
        0
      );
      const unitsReceived = receiving.items.reduce(
        (sum, item) => sum + item.quantityReceived,
        0
      );

      return {
        id: receiving.id,
        receivingNumber: receiving.receivingNumber,
        poNumber: receiving.purchaseOrder.poNumber,
        supplier: receiving.purchaseOrder.supplier.name,
        status: receiving.status,
        statusLabel: formatStatus(receiving.status),
        receivedBy: receiving.receivedBy.name,
        receivedAt: dateFormatter.format(receiving.receivedAt),
        itemCount: receiving.items.length,
        unitsReceived,
        totalValue: formatPhp(totalValue),
        notes: receiving.notes ?? "Stock received from supplier.",
      };
    }),
  };
}

export async function createSupplier(
  membership: CurrentMembership,
  input: CreateSupplierInput
) {
  const name = input.name.trim();
  const contactName = normalizeNullableText(input.contactName);
  const email = normalizeNullableText(input.email)?.toLowerCase() ?? null;
  const phone = normalizeNullableText(input.phone);
  const address = normalizeNullableText(input.address);

  if (name.length < 2) {
    throw new PurchasingError("BAD_REQUEST", "Supplier name is too short.");
  }

  const prisma = getPrisma();
  const existingSupplier = await prisma.supplier.findFirst({
    where: {
      organizationId: membership.organization.id,
      name,
    },
    select: {
      id: true,
      isActive: true,
    },
  });

  if (existingSupplier?.isActive) {
    throw new PurchasingError("CONFLICT", `${name} already exists.`);
  }

  const supplier = existingSupplier
    ? await prisma.supplier.update({
        where: {
          id: existingSupplier.id,
        },
        data: {
          contactName,
          email,
          phone,
          address,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          contactName: true,
          phone: true,
          email: true,
        },
      })
    : await prisma.supplier.create({
        data: {
          organizationId: membership.organization.id,
          name,
          contactName,
          email,
          phone,
          address,
        },
        select: {
          id: true,
          name: true,
          contactName: true,
          phone: true,
          email: true,
        },
      });

  await prisma.activityLog.create({
    data: {
      organizationId: membership.organization.id,
      userId: membership.user.id,
      action: "CREATE",
      entity: "Supplier",
      entityId: supplier.id,
      description: `Created supplier ${supplier.name}.`,
      metadata: {
        contactName: supplier.contactName,
        phone: supplier.phone,
        email: supplier.email,
      },
    },
  });

  return {
    id: supplier.id,
    name: supplier.name,
    contactLine:
      [supplier.contactName, supplier.phone, supplier.email]
        .filter(Boolean)
        .join(" / ") || "Supplier desk",
  };
}

export async function createPurchaseOrder(
  membership: CurrentMembership,
  input: CreatePurchaseOrderInput
) {
  const location = resolveReceivingLocation(membership, input.locationId);

  if (input.items.length === 0) {
    throw new PurchasingError("BAD_REQUEST", "Add at least one product to the order.");
  }

  const requestedProductIds = new Set<string>();

  for (const item of input.items) {
    if (requestedProductIds.has(item.productId)) {
      throw new PurchasingError("BAD_REQUEST", "Each product can appear once per order.");
    }

    if (!Number.isInteger(item.quantityOrdered) || item.quantityOrdered < 1) {
      throw new PurchasingError("BAD_REQUEST", "Ordered quantities must be whole numbers.");
    }

    if (!Number.isFinite(item.unitCost) || item.unitCost <= 0) {
      throw new PurchasingError("BAD_REQUEST", "Unit cost must be greater than zero.");
    }

    requestedProductIds.add(item.productId);
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const [supplier, products] = await Promise.all([
        tx.supplier.findFirst({
          where: {
            id: input.supplierId,
            organizationId: membership.organization.id,
            isActive: true,
          },
          select: {
            id: true,
            name: true,
          },
        }),
        tx.product.findMany({
          where: {
            id: {
              in: input.items.map((item) => item.productId),
            },
            organizationId: membership.organization.id,
            status: ProductStatus.ACTIVE,
          },
          select: {
            id: true,
            name: true,
            supplierId: true,
          },
        }),
      ]);

      if (!supplier) {
        throw new PurchasingError("NOT_FOUND", "Supplier was not found.");
      }

      if (products.length !== input.items.length) {
        throw new PurchasingError("NOT_FOUND", "One or more products were not found.");
      }

      const productById = new Map(products.map((product) => [product.id, product]));
      const orderLines = input.items.map((item) => {
        const product = productById.get(item.productId);

        if (!product) {
          throw new PurchasingError("NOT_FOUND", "Product was not found.");
        }

        if (product.supplierId && product.supplierId !== supplier.id) {
          throw new PurchasingError(
            "BAD_REQUEST",
            `${product.name} belongs to another supplier.`
          );
        }

        const unitCostCents = toCents(item.unitCost);
        const totalCents = unitCostCents * item.quantityOrdered;

        return {
          product,
          quantityOrdered: item.quantityOrdered,
          unitCostCents,
          totalCents,
        };
      });
      const subtotalCents = orderLines.reduce(
        (sum, line) => sum + line.totalCents,
        0
      );
      const poNumber = generatePoNumber();
      const purchaseOrder = await tx.purchaseOrder.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          supplierId: supplier.id,
          userId: membership.user.id,
          poNumber,
          status: PurchaseOrderStatus.ORDERED,
          orderedAt: new Date(),
          subtotal: money(subtotalCents),
          grandTotal: money(subtotalCents),
          items: {
            create: orderLines.map((line) => ({
              productId: line.product.id,
              quantityOrdered: line.quantityOrdered,
              unitCost: money(line.unitCostCents),
              total: money(line.totalCents),
            })),
          },
        },
        select: {
          id: true,
          poNumber: true,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "CREATE",
          entity: "PurchaseOrder",
          entityId: purchaseOrder.id,
          description: `Created ${purchaseOrder.poNumber} for ${supplier.name}.`,
          metadata: {
            supplier: supplier.name,
            locationId: location.id,
            unitsOrdered: orderLines.reduce(
              (sum, line) => sum + line.quantityOrdered,
              0
            ),
            valueOrdered: money(subtotalCents),
          },
        },
      });

      return {
        id: purchaseOrder.id,
        poNumber: purchaseOrder.poNumber,
        supplier: supplier.name,
        unitsOrdered: orderLines.reduce(
          (sum, line) => sum + line.quantityOrdered,
          0
        ),
        valueOrdered: formatPhp(subtotalCents / 100),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}

export async function postReceiving(
  membership: CurrentMembership,
  input: PostReceivingInput
) {
  const location = resolveReceivingLocation(membership, input.locationId);
  const notes = input.notes?.trim() || null;

  if (notes && notes.length > 240) {
    throw new PurchasingError("BAD_REQUEST", "Receiving notes must be concise.");
  }

  if (input.items.length === 0) {
    throw new PurchasingError("BAD_REQUEST", "Receive at least one purchase order line.");
  }

  const requestedQuantities = new Map<string, number>();

  for (const item of input.items) {
    if (!Number.isInteger(item.quantityReceived) || item.quantityReceived < 1) {
      throw new PurchasingError("BAD_REQUEST", "Received quantities must be whole numbers.");
    }

    if (requestedQuantities.has(item.purchaseOrderItemId)) {
      throw new PurchasingError("BAD_REQUEST", "Each purchase order line can appear once.");
    }

    requestedQuantities.set(item.purchaseOrderItemId, item.quantityReceived);
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const purchaseOrder = await tx.purchaseOrder.findFirst({
        where: {
          id: input.purchaseOrderId,
          organizationId: membership.organization.id,
          locationId: location.id,
        },
        select: {
          id: true,
          poNumber: true,
          status: true,
          supplier: {
            select: {
              name: true,
            },
          },
          items: {
            select: {
              id: true,
              productId: true,
              quantityOrdered: true,
              quantityReceived: true,
              unitCost: true,
              product: {
                select: {
                  name: true,
                  sku: true,
                },
              },
            },
          },
        },
      });

      if (!purchaseOrder) {
        throw new PurchasingError("NOT_FOUND", "Purchase order was not found for this location.");
      }

      if (
        purchaseOrder.status !== PurchaseOrderStatus.ORDERED &&
        purchaseOrder.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
      ) {
        throw new PurchasingError("BAD_REQUEST", "Only ordered purchase orders can be received.");
      }

      const orderItemById = new Map(
        purchaseOrder.items.map((item) => [item.id, item])
      );
      const nextReceivedByItemId = new Map(
        purchaseOrder.items.map((item) => [item.id, item.quantityReceived])
      );
      const receivingLines: {
        purchaseOrderItemId: string;
        productId: string;
        inventoryItemId: string;
        productName: string;
        sku: string;
        quantityReceived: number;
        unitCostCents: number;
        totalCents: number;
        beforeQuantity: number;
        afterQuantity: number;
      }[] = [];

      for (const [purchaseOrderItemId, quantityReceived] of requestedQuantities) {
        const orderItem = orderItemById.get(purchaseOrderItemId);

        if (!orderItem) {
          throw new PurchasingError("BAD_REQUEST", "Received line is not part of this purchase order.");
        }

        const quantityRemaining =
          orderItem.quantityOrdered - orderItem.quantityReceived;

        if (quantityReceived > quantityRemaining) {
          throw new PurchasingError(
            "BAD_REQUEST",
            `${orderItem.product.name} only has ${quantityRemaining} units remaining.`
          );
        }

        let inventoryItem = await tx.inventoryItem.findUnique({
          where: {
            locationId_productId: {
              locationId: location.id,
              productId: orderItem.productId,
            },
          },
          select: {
            id: true,
            quantity: true,
          },
        });

        if (!inventoryItem) {
          inventoryItem = await tx.inventoryItem.create({
            data: {
              organizationId: membership.organization.id,
              locationId: location.id,
              productId: orderItem.productId,
              quantity: 0,
            },
            select: {
              id: true,
              quantity: true,
            },
          });
        }

        const beforeQuantity = inventoryItem.quantity;
        const afterQuantity = beforeQuantity + quantityReceived;
        const updatedInventory = await tx.inventoryItem.updateMany({
          where: {
            id: inventoryItem.id,
            quantity: beforeQuantity,
          },
          data: {
            quantity: {
              increment: quantityReceived,
            },
          },
        });

        if (updatedInventory.count !== 1) {
          throw new PurchasingError("CONFLICT", "Stock changed before receiving was posted.");
        }

        await tx.purchaseOrderItem.update({
          where: {
            id: orderItem.id,
          },
          data: {
            quantityReceived: {
              increment: quantityReceived,
            },
          },
        });

        nextReceivedByItemId.set(
          orderItem.id,
          (nextReceivedByItemId.get(orderItem.id) ?? 0) + quantityReceived
        );

        const unitCostCents = toCents(toNumber(orderItem.unitCost));

        receivingLines.push({
          purchaseOrderItemId: orderItem.id,
          productId: orderItem.productId,
          inventoryItemId: inventoryItem.id,
          productName: orderItem.product.name,
          sku: orderItem.product.sku,
          quantityReceived,
          unitCostCents,
          totalCents: unitCostCents * quantityReceived,
          beforeQuantity,
          afterQuantity,
        });
      }

      const totalReceivedUnits = receivingLines.reduce(
        (sum, line) => sum + line.quantityReceived,
        0
      );
      const totalReceivedValueCents = receivingLines.reduce(
        (sum, line) => sum + line.totalCents,
        0
      );
      const receivingNumber = generateReceivingNumber();
      const receiving = await tx.receiving.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          purchaseOrderId: purchaseOrder.id,
          receivedById: membership.user.id,
          receivingNumber,
          status: ReceivingStatus.POSTED,
          notes,
          items: {
            create: receivingLines.map((line) => ({
              purchaseOrderItemId: line.purchaseOrderItemId,
              productId: line.productId,
              inventoryItemId: line.inventoryItemId,
              quantityReceived: line.quantityReceived,
              unitCost: money(line.unitCostCents),
              total: money(line.totalCents),
              beforeQuantity: line.beforeQuantity,
              afterQuantity: line.afterQuantity,
            })),
          },
        },
        select: {
          id: true,
          receivingNumber: true,
        },
      });

      for (const line of receivingLines) {
        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: location.id,
            inventoryItemId: line.inventoryItemId,
            productId: line.productId,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.RECEIVING,
            quantity: line.quantityReceived,
            beforeQuantity: line.beforeQuantity,
            afterQuantity: line.afterQuantity,
            reason: `Received against ${purchaseOrder.poNumber}`,
            referenceId: receiving.id,
            referenceNo: receiving.receivingNumber,
          },
        });
      }

      const totalOrdered = purchaseOrder.items.reduce(
        (sum, item) => sum + item.quantityOrdered,
        0
      );
      const totalReceived = purchaseOrder.items.reduce(
        (sum, item) => sum + (nextReceivedByItemId.get(item.id) ?? 0),
        0
      );
      const nextStatus =
        totalReceived >= totalOrdered
          ? PurchaseOrderStatus.RECEIVED
          : PurchaseOrderStatus.PARTIALLY_RECEIVED;

      await tx.purchaseOrder.update({
        where: {
          id: purchaseOrder.id,
        },
        data: {
          status: nextStatus,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "RECEIVING",
          entity: "Receiving",
          entityId: receiving.id,
          description: `Posted ${receiving.receivingNumber} for ${purchaseOrder.poNumber}.`,
          metadata: {
            poNumber: purchaseOrder.poNumber,
            receivingNumber: receiving.receivingNumber,
            supplier: purchaseOrder.supplier.name,
            unitsReceived: totalReceivedUnits,
            valueReceived: money(totalReceivedValueCents),
          },
        },
      });

      return {
        id: receiving.id,
        receivingNumber: receiving.receivingNumber,
        poNumber: purchaseOrder.poNumber,
        supplier: purchaseOrder.supplier.name,
        unitsReceived: totalReceivedUnits,
        valueReceived: formatPhp(totalReceivedValueCents / 100),
        purchaseOrderStatus: nextStatus,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}
