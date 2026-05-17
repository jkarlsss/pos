import "server-only";

import {
  InventoryMovementType,
  Prisma,
  ProductStatus,
  StockTransferStatus,
  type MembershipRole,
} from "@/generated/prisma/client";
import type {
  CurrentLocation,
  CurrentMembership,
} from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type TransfersErrorCode =
  | "BAD_REQUEST"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT";
type StockTransferStatusValue =
  (typeof StockTransferStatus)[keyof typeof StockTransferStatus];

export class TransfersError extends Error {
  constructor(
    readonly code: TransfersErrorCode,
    message: string
  ) {
    super(message);
    this.name = "TransfersError";
  }
}

export type TransferWorkspaceMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "stock" | "skus" | "outgoing" | "incoming";
  tone: string;
};

export type TransferStockItem = {
  inventoryItemId: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string;
  supplier: string;
  stock: number;
  reorderLevel: number;
  cost: string;
  costValue: number;
  stockValue: string;
  status: "Out" | "Low" | "Healthy";
};

export type TransferRecordLine = {
  id: string;
  name: string;
  sku: string;
  quantityDispatched: number;
  quantityReceived: number;
  quantityInTransit: number;
};

export type TransferRecord = {
  id: string;
  transferNumber: string;
  status: StockTransferStatusValue;
  statusLabel: string;
  direction: "OUTGOING" | "INCOMING";
  directionLabel: string;
  sourceLocationId: string;
  destinationLocationId: string;
  sourceLocation: string;
  destinationLocation: string;
  counterparty: string;
  createdBy: string;
  dispatchedBy: string;
  receivedBy: string;
  createdAt: string;
  dispatchedAt: string;
  receivedAt: string;
  notes: string;
  itemCount: number;
  unitsDispatched: number;
  unitsReceived: number;
  unitsInTransit: number;
  canReceive: boolean;
  lifecycleNote: string;
  lines: TransferRecordLine[];
};

export type TransferLanePressure = {
  location: string;
  outgoingUnits: number;
  incomingUnits: number;
  share: number;
};

export type TransfersWorkspaceData = {
  location: CurrentLocation;
  locations: CurrentLocation[];
  role: MembershipRole;
  summaryLine: string;
  metrics: TransferWorkspaceMetric[];
  stockItems: TransferStockItem[];
  transfers: TransferRecord[];
  lanePressure: TransferLanePressure[];
};

export type DispatchTransferInput = {
  sourceLocationId?: string;
  destinationLocationId: string;
  notes?: string | null;
  items: {
    inventoryItemId: string;
    quantity: number;
  }[];
};

export type ReceiveTransferInput = {
  transferId: string;
  notes?: string | null;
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

function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function generateTransferNumber(now = new Date()) {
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

  return `TRF-${stamp}-${time}-${suffix}`;
}

function resolveTransferLocation(
  membership: CurrentMembership,
  locationId?: string
): CurrentLocation {
  const location = locationId
    ? membership.locations.find((candidate) => candidate.id === locationId)
    : membership.locations.find((candidate) => candidate.type === "STOCK_ONLY") ??
      membership.defaultLocation ??
      membership.locations[0];

  if (!location) {
    throw new TransfersError("FORBIDDEN", "No active transfer location is available.");
  }

  return location;
}

function getAccessibleLocation(
  membership: CurrentMembership,
  locationId: string
): CurrentLocation {
  const location = membership.locations.find(
    (candidate) => candidate.id === locationId
  );

  if (!location) {
    throw new TransfersError("FORBIDDEN", "You do not have access to that location.");
  }

  return location;
}

function getStockStatus(quantity: number, reorderLevel: number) {
  if (quantity <= 0) {
    return "Out" as const;
  }

  if (quantity <= reorderLevel) {
    return "Low" as const;
  }

  return "Healthy" as const;
}

function getLifecycleNote(
  transfer: {
    status: StockTransferStatusValue;
    unitsInTransit: number;
    sourceLocation: string;
    destinationLocation: string;
    receivedAt: string;
  }
) {
  if (transfer.status === StockTransferStatus.DISPATCHED) {
    return `${transfer.unitsInTransit} units in transit to ${transfer.destinationLocation}.`;
  }

  if (transfer.status === StockTransferStatus.RECEIVED) {
    return `Received at ${transfer.destinationLocation} on ${transfer.receivedAt}.`;
  }

  if (transfer.status === StockTransferStatus.CANCELLED) {
    return `Cancelled before stock reached ${transfer.destinationLocation}.`;
  }

  return `Draft transfer from ${transfer.sourceLocation} to ${transfer.destinationLocation}.`;
}

export async function getTransfersWorkspaceData(
  membership: CurrentMembership,
  sourceLocationId?: string
): Promise<TransfersWorkspaceData> {
  const location = resolveTransferLocation(membership, sourceLocationId);
  const accessibleLocationIds = membership.locations.map((item) => item.id);
  const prisma = getPrisma();

  const [inventoryItems, stockTransfers] = await Promise.all([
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
            costPrice: true,
            category: {
              select: {
                name: true,
              },
            },
            supplier: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ quantity: "desc" }, { product: { name: "asc" } }],
    }),
    prisma.stockTransfer.findMany({
      where: {
        organizationId: membership.organization.id,
        OR: [
          { sourceLocationId: location.id },
          { destinationLocationId: location.id },
        ],
      },
      select: {
        id: true,
        transferNumber: true,
        status: true,
        notes: true,
        dispatchedAt: true,
        receivedAt: true,
        createdAt: true,
        sourceLocationId: true,
        destinationLocationId: true,
        sourceLocation: {
          select: {
            name: true,
          },
        },
        destinationLocation: {
          select: {
            name: true,
          },
        },
        createdBy: {
          select: {
            name: true,
          },
        },
        dispatch: {
          select: {
            notes: true,
            dispatchedAt: true,
            dispatchedBy: {
              select: {
                name: true,
              },
            },
          },
        },
        receipt: {
          select: {
            notes: true,
            receivedAt: true,
            receivedBy: {
              select: {
                name: true,
              },
            },
          },
        },
        items: {
          select: {
            id: true,
            quantityDispatched: true,
            quantityReceived: true,
            product: {
              select: {
                name: true,
                sku: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 30,
    }),
  ]);

  const stockItems = inventoryItems.map((item) => {
    const costValue = toNumber(item.product.costPrice);
    const stockValue = costValue * item.quantity;

    return {
      inventoryItemId: item.id,
      productId: item.product.id,
      name: item.product.name,
      sku: item.product.sku,
      barcode: item.product.barcode,
      category: item.product.category?.name ?? "Uncategorized",
      supplier: item.product.supplier?.name ?? "No supplier",
      stock: item.quantity,
      reorderLevel: item.reorderLevel,
      cost: formatPhp(costValue),
      costValue,
      stockValue: formatPhp(stockValue),
      status: getStockStatus(item.quantity, item.reorderLevel),
    };
  });

  const transfers = stockTransfers.map((transfer) => {
    const unitsDispatched = transfer.items.reduce(
      (sum, item) => sum + item.quantityDispatched,
      0
    );
    const unitsReceived = transfer.items.reduce(
      (sum, item) => sum + item.quantityReceived,
      0
    );
    const unitsInTransit =
      transfer.status === StockTransferStatus.DISPATCHED
        ? Math.max(0, unitsDispatched - unitsReceived)
        : 0;
    const direction: TransferRecord["direction"] =
      transfer.sourceLocationId === location.id ? "OUTGOING" : "INCOMING";
    const dispatchedAt =
      transfer.dispatch?.dispatchedAt ?? transfer.dispatchedAt ?? null;
    const receivedAt = transfer.receipt?.receivedAt ?? transfer.receivedAt ?? null;
    const mapped: Omit<TransferRecord, "lifecycleNote"> = {
      id: transfer.id,
      transferNumber: transfer.transferNumber,
      status: transfer.status,
      statusLabel: formatStatus(transfer.status),
      direction,
      directionLabel: direction === "OUTGOING" ? "Outgoing" : "Incoming",
      sourceLocationId: transfer.sourceLocationId,
      destinationLocationId: transfer.destinationLocationId,
      sourceLocation: transfer.sourceLocation.name,
      destinationLocation: transfer.destinationLocation.name,
      counterparty:
        direction === "OUTGOING"
          ? transfer.destinationLocation.name
          : transfer.sourceLocation.name,
      createdBy: transfer.createdBy.name,
      dispatchedBy: transfer.dispatch?.dispatchedBy.name ?? "Not dispatched",
      receivedBy: transfer.receipt?.receivedBy.name ?? "Not received",
      createdAt: dateFormatter.format(transfer.createdAt),
      dispatchedAt: dispatchedAt ? dateFormatter.format(dispatchedAt) : "Not dispatched",
      receivedAt: receivedAt ? dateFormatter.format(receivedAt) : "Not received",
      notes:
        transfer.receipt?.notes ??
        transfer.dispatch?.notes ??
        transfer.notes ??
        "Location stock transfer.",
      itemCount: transfer.items.length,
      unitsDispatched,
      unitsReceived,
      unitsInTransit,
      canReceive:
        transfer.status === StockTransferStatus.DISPATCHED &&
        accessibleLocationIds.includes(transfer.destinationLocationId),
      lines: transfer.items.map((item) => ({
        id: item.id,
        name: item.product.name,
        sku: item.product.sku,
        quantityDispatched: item.quantityDispatched,
        quantityReceived: item.quantityReceived,
        quantityInTransit: Math.max(
          0,
          item.quantityDispatched - item.quantityReceived
        ),
      })),
    };

    return {
      ...mapped,
      lifecycleNote: getLifecycleNote(mapped),
    };
  });

  const totalStockUnits = stockItems.reduce((sum, item) => sum + item.stock, 0);
  const transferableSkus = stockItems.filter((item) => item.stock > 0).length;
  const outgoingInTransit = transfers
    .filter(
      (transfer) =>
        transfer.status === StockTransferStatus.DISPATCHED &&
        transfer.sourceLocationId === location.id
    )
    .reduce((sum, transfer) => sum + transfer.unitsInTransit, 0);
  const incomingInTransit = transfers
    .filter(
      (transfer) =>
        transfer.status === StockTransferStatus.DISPATCHED &&
        transfer.destinationLocationId === location.id
    )
    .reduce((sum, transfer) => sum + transfer.unitsInTransit, 0);

  const laneMap = new Map<
    string,
    { outgoingUnits: number; incomingUnits: number }
  >();

  for (const transfer of transfers) {
    if (transfer.status !== StockTransferStatus.DISPATCHED) {
      continue;
    }

    const current = laneMap.get(transfer.counterparty) ?? {
      outgoingUnits: 0,
      incomingUnits: 0,
    };

    if (transfer.direction === "OUTGOING") {
      current.outgoingUnits += transfer.unitsInTransit;
    } else {
      current.incomingUnits += transfer.unitsInTransit;
    }

    laneMap.set(transfer.counterparty, current);
  }

  const maxLaneUnits = Math.max(
    ...[...laneMap.values()].map(
      (lane) => lane.outgoingUnits + lane.incomingUnits
    ),
    1
  );

  return {
    location,
    locations: membership.locations,
    role: membership.role,
    summaryLine: `${location.name} has ${wholeNumberFormatter.format(totalStockUnits)} units on hand and ${wholeNumberFormatter.format(incomingInTransit)} units inbound.`,
    metrics: [
      {
        label: "Stock on hand",
        value: wholeNumberFormatter.format(totalStockUnits),
        detail: `${stockItems.length} active SKUs at source`,
        icon: "stock",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Transferable SKUs",
        value: wholeNumberFormatter.format(transferableSkus),
        detail: "Products with available quantity",
        icon: "skus",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Outgoing transit",
        value: wholeNumberFormatter.format(outgoingInTransit),
        detail: "Dispatched from this location",
        icon: "outgoing",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Incoming transit",
        value: wholeNumberFormatter.format(incomingInTransit),
        detail: "Awaiting receipt here",
        icon: "incoming",
        tone: "bg-chart-4/10 text-chart-4",
      },
    ],
    stockItems,
    transfers,
    lanePressure: [...laneMap.entries()]
      .map(([counterparty, lane]) => {
        const totalUnits = lane.outgoingUnits + lane.incomingUnits;

        return {
          location: counterparty,
          outgoingUnits: lane.outgoingUnits,
          incomingUnits: lane.incomingUnits,
          share:
            totalUnits > 0
              ? Math.max(8, Math.round((totalUnits / maxLaneUnits) * 100))
              : 0,
        };
      })
      .sort(
        (left, right) =>
          right.outgoingUnits +
          right.incomingUnits -
          (left.outgoingUnits + left.incomingUnits)
      )
      .slice(0, 6),
  };
}

export async function dispatchTransfer(
  membership: CurrentMembership,
  input: DispatchTransferInput
) {
  const sourceLocation = resolveTransferLocation(
    membership,
    input.sourceLocationId
  );
  const destinationLocation = getAccessibleLocation(
    membership,
    input.destinationLocationId
  );
  const notes = input.notes?.trim() || null;

  if (sourceLocation.id === destinationLocation.id) {
    throw new TransfersError("BAD_REQUEST", "Choose two different locations.");
  }

  if (notes && notes.length > 240) {
    throw new TransfersError("BAD_REQUEST", "Transfer notes must be concise.");
  }

  if (input.items.length === 0) {
    throw new TransfersError("BAD_REQUEST", "Dispatch at least one stock item.");
  }

  const requestedQuantities = new Map<string, number>();

  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new TransfersError("BAD_REQUEST", "Transfer quantities must be whole numbers.");
    }

    if (requestedQuantities.has(item.inventoryItemId)) {
      throw new TransfersError("BAD_REQUEST", "Each stock item can appear once.");
    }

    requestedQuantities.set(item.inventoryItemId, item.quantity);
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const inventoryItems = await tx.inventoryItem.findMany({
        where: {
          id: {
            in: [...requestedQuantities.keys()],
          },
          organizationId: membership.organization.id,
          locationId: sourceLocation.id,
        },
        select: {
          id: true,
          quantity: true,
          productId: true,
          product: {
            select: {
              name: true,
              sku: true,
            },
          },
        },
      });

      if (inventoryItems.length !== requestedQuantities.size) {
        throw new TransfersError("NOT_FOUND", "One or more source stock items were not found.");
      }

      const transferLines = inventoryItems.map((item) => {
        const quantity = requestedQuantities.get(item.id) ?? 0;

        if (quantity > item.quantity) {
          throw new TransfersError(
            "BAD_REQUEST",
            `${item.product.name} only has ${item.quantity} units available.`
          );
        }

        return {
          inventoryItemId: item.id,
          productId: item.productId,
          productName: item.product.name,
          sku: item.product.sku,
          quantity,
          beforeQuantity: item.quantity,
          afterQuantity: item.quantity - quantity,
        };
      });

      const transferNumber = generateTransferNumber();
      const transfer = await tx.stockTransfer.create({
        data: {
          organizationId: membership.organization.id,
          transferNumber,
          sourceLocationId: sourceLocation.id,
          destinationLocationId: destinationLocation.id,
          createdById: membership.user.id,
          status: StockTransferStatus.DISPATCHED,
          notes,
          dispatchedAt: new Date(),
          items: {
            create: transferLines.map((line) => ({
              productId: line.productId,
              quantityDispatched: line.quantity,
            })),
          },
          dispatch: {
            create: {
              dispatchedById: membership.user.id,
              notes,
            },
          },
        },
        select: {
          id: true,
          transferNumber: true,
        },
      });

      for (const line of transferLines) {
        const updated = await tx.inventoryItem.updateMany({
          where: {
            id: line.inventoryItemId,
            quantity: line.beforeQuantity,
          },
          data: {
            quantity: {
              decrement: line.quantity,
            },
          },
        });

        if (updated.count !== 1) {
          throw new TransfersError("CONFLICT", "Stock changed before transfer dispatch.");
        }

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: sourceLocation.id,
            inventoryItemId: line.inventoryItemId,
            productId: line.productId,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.TRANSFER_DISPATCH,
            quantity: -line.quantity,
            beforeQuantity: line.beforeQuantity,
            afterQuantity: line.afterQuantity,
            reason: `Dispatched to ${destinationLocation.name}`,
            referenceId: transfer.id,
            referenceNo: transfer.transferNumber,
          },
        });
      }

      const unitsDispatched = transferLines.reduce(
        (sum, line) => sum + line.quantity,
        0
      );

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "TRANSFER",
          entity: "StockTransfer",
          entityId: transfer.id,
          description: `Dispatched ${transfer.transferNumber} from ${sourceLocation.name} to ${destinationLocation.name}.`,
          metadata: {
            transferNumber: transfer.transferNumber,
            sourceLocation: sourceLocation.name,
            destinationLocation: destinationLocation.name,
            unitsDispatched,
          },
        },
      });

      return {
        id: transfer.id,
        transferNumber: transfer.transferNumber,
        sourceLocation: sourceLocation.name,
        destinationLocation: destinationLocation.name,
        unitsDispatched,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}

export async function receiveTransfer(
  membership: CurrentMembership,
  input: ReceiveTransferInput
) {
  const notes = input.notes?.trim() || null;

  if (notes && notes.length > 240) {
    throw new TransfersError("BAD_REQUEST", "Receipt notes must be concise.");
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: {
          id: input.transferId,
          organizationId: membership.organization.id,
        },
        select: {
          id: true,
          transferNumber: true,
          status: true,
          destinationLocationId: true,
          sourceLocation: {
            select: {
              name: true,
            },
          },
          destinationLocation: {
            select: {
              name: true,
            },
          },
          receipt: {
            select: {
              id: true,
            },
          },
          items: {
            select: {
              id: true,
              productId: true,
              quantityDispatched: true,
              quantityReceived: true,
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

      if (!transfer) {
        throw new TransfersError("NOT_FOUND", "Stock transfer was not found.");
      }

      const destinationLocation = getAccessibleLocation(
        membership,
        transfer.destinationLocationId
      );

      if (transfer.status !== StockTransferStatus.DISPATCHED) {
        throw new TransfersError("BAD_REQUEST", "Only dispatched transfers can be received.");
      }

      if (transfer.receipt) {
        throw new TransfersError("CONFLICT", "This transfer has already been received.");
      }

      const transferLines = transfer.items
        .map((item) => ({
          stockTransferItemId: item.id,
          productId: item.productId,
          productName: item.product.name,
          sku: item.product.sku,
          quantityToReceive: Math.max(
            0,
            item.quantityDispatched - item.quantityReceived
          ),
        }))
        .filter((line) => line.quantityToReceive > 0);

      if (transferLines.length === 0) {
        throw new TransfersError("BAD_REQUEST", "This transfer has no units left to receive.");
      }

      let unitsReceived = 0;

      for (const line of transferLines) {
        let destinationInventory = await tx.inventoryItem.findUnique({
          where: {
            locationId_productId: {
              locationId: destinationLocation.id,
              productId: line.productId,
            },
          },
          select: {
            id: true,
            quantity: true,
          },
        });

        if (!destinationInventory) {
          destinationInventory = await tx.inventoryItem.create({
            data: {
              organizationId: membership.organization.id,
              locationId: destinationLocation.id,
              productId: line.productId,
              quantity: 0,
            },
            select: {
              id: true,
              quantity: true,
            },
          });
        }

        const beforeQuantity = destinationInventory.quantity;
        const afterQuantity = beforeQuantity + line.quantityToReceive;
        const updatedInventory = await tx.inventoryItem.updateMany({
          where: {
            id: destinationInventory.id,
            quantity: beforeQuantity,
          },
          data: {
            quantity: {
              increment: line.quantityToReceive,
            },
          },
        });

        if (updatedInventory.count !== 1) {
          throw new TransfersError("CONFLICT", "Destination stock changed before receipt.");
        }

        await tx.stockTransferItem.update({
          where: {
            id: line.stockTransferItemId,
          },
          data: {
            quantityReceived: {
              increment: line.quantityToReceive,
            },
          },
        });

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: destinationLocation.id,
            inventoryItemId: destinationInventory.id,
            productId: line.productId,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.TRANSFER_RECEIPT,
            quantity: line.quantityToReceive,
            beforeQuantity,
            afterQuantity,
            reason: `Received from ${transfer.sourceLocation.name}`,
            referenceId: transfer.id,
            referenceNo: transfer.transferNumber,
          },
        });

        unitsReceived += line.quantityToReceive;
      }

      const receivedAt = new Date();

      await tx.transferReceipt.create({
        data: {
          stockTransferId: transfer.id,
          receivedById: membership.user.id,
          notes,
          receivedAt,
        },
      });

      await tx.stockTransfer.update({
        where: {
          id: transfer.id,
        },
        data: {
          status: StockTransferStatus.RECEIVED,
          receivedAt,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "TRANSFER",
          entity: "StockTransfer",
          entityId: transfer.id,
          description: `Received ${transfer.transferNumber} at ${destinationLocation.name}.`,
          metadata: {
            transferNumber: transfer.transferNumber,
            sourceLocation: transfer.sourceLocation.name,
            destinationLocation: destinationLocation.name,
            unitsReceived,
          },
        },
      });

      return {
        id: transfer.id,
        transferNumber: transfer.transferNumber,
        sourceLocation: transfer.sourceLocation.name,
        destinationLocation: transfer.destinationLocation.name,
        unitsReceived,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}
