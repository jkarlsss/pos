import "server-only";

import {
  InventoryMovementType,
  ProductStatus,
  Prisma,
  type MembershipRole,
} from "@/generated/prisma/client";
import type { CurrentLocation, CurrentMembership } from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

type InventoryErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";

export class InventoryError extends Error {
  constructor(
    readonly code: InventoryErrorCode,
    message: string
  ) {
    super(message);
    this.name = "InventoryError";
  }
}

export type InventoryWorkspaceItem = {
  inventoryItemId: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string;
  brand: string;
  supplier: string;
  stock: number;
  reorderLevel: number;
  cost: string;
  costValue: number;
  price: string;
  priceValue: number;
  stockValue: string;
  retailValue: string;
  status: "Out" | "Low" | "Healthy";
};

export type InventoryWorkspaceMetric = {
  label: string;
  value: string;
  detail: string;
  icon: "units" | "value" | "low" | "out";
  tone: string;
};

export type InventoryCategoryPressure = {
  label: string;
  skuCount: number;
  units: number;
  lowStockCount: number;
  share: number;
};

export type InventoryMovement = {
  id: string;
  productName: string;
  sku: string | null;
  type: string;
  quantity: number;
  beforeQuantity: number;
  afterQuantity: number;
  reason: string;
  referenceNo: string;
  staffMember: string;
  createdAt: string;
};

export type InventoryCatalogReferences = {
  categories: string[];
  brands: string[];
  suppliers: string[];
};

export type InventoryWorkspaceData = {
  location: CurrentLocation;
  locations: CurrentLocation[];
  role: MembershipRole;
  metrics: InventoryWorkspaceMetric[];
  items: InventoryWorkspaceItem[];
  catalogReferences: InventoryCatalogReferences;
  categoryPressure: InventoryCategoryPressure[];
  recentMovements: InventoryMovement[];
};

export type RecordInventoryAdjustmentInput = {
  locationId?: string;
  inventoryItemId: string;
  quantityDelta: number;
  reason: string;
};

export type CreateInventoryProductInput = {
  locationId?: string;
  name: string;
  sku: string;
  barcode?: string | null;
  categoryName?: string | null;
  brandName?: string | null;
  supplierName?: string | null;
  costPrice: number;
  sellingPrice: number;
  openingQuantity: number;
  reorderLevel: number;
};

const wholeNumberFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

const timeFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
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

function resolveInventoryLocation(
  membership: CurrentMembership,
  locationId?: string
): CurrentLocation {
  const location = locationId
    ? membership.locations.find((candidate) => candidate.id === locationId)
    : membership.defaultLocation ?? membership.locations[0];

  if (!location) {
    throw new InventoryError("FORBIDDEN", "No active inventory location is available.");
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

function formatMovementType(type: InventoryMovementType) {
  return type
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

async function resolveCategoryId(
  tx: Prisma.TransactionClient,
  organizationId: string,
  name: string | null
) {
  if (!name) {
    return null;
  }

  const category = await tx.category.upsert({
    where: {
      organizationId_name: {
        organizationId,
        name,
      },
    },
    update: {
      isActive: true,
    },
    create: {
      organizationId,
      name,
    },
    select: {
      id: true,
    },
  });

  return category.id;
}

async function resolveBrandId(
  tx: Prisma.TransactionClient,
  organizationId: string,
  name: string | null
) {
  if (!name) {
    return null;
  }

  const brand = await tx.brand.upsert({
    where: {
      organizationId_name: {
        organizationId,
        name,
      },
    },
    update: {
      isActive: true,
    },
    create: {
      organizationId,
      name,
    },
    select: {
      id: true,
    },
  });

  return brand.id;
}

async function resolveSupplierId(
  tx: Prisma.TransactionClient,
  organizationId: string,
  name: string | null
) {
  if (!name) {
    return null;
  }

  const existingSupplier = await tx.supplier.findFirst({
    where: {
      organizationId,
      name,
    },
    select: {
      id: true,
    },
  });

  if (existingSupplier) {
    await tx.supplier.update({
      where: {
        id: existingSupplier.id,
      },
      data: {
        isActive: true,
      },
    });

    return existingSupplier.id;
  }

  const supplier = await tx.supplier.create({
    data: {
      organizationId,
      name,
    },
    select: {
      id: true,
    },
  });

  return supplier.id;
}

export async function getInventoryWorkspaceData(
  membership: CurrentMembership,
  locationId?: string
): Promise<InventoryWorkspaceData> {
  const location = resolveInventoryLocation(membership, locationId);
  const prisma = getPrisma();

  const [
    inventoryItems,
    recentMovements,
    categoryReferences,
    brandReferences,
    supplierReferences,
  ] = await Promise.all([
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
            supplier: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ quantity: "asc" }, { product: { name: "asc" } }],
    }),
    prisma.inventoryMovement.findMany({
      where: {
        organizationId: membership.organization.id,
        locationId: location.id,
      },
      select: {
        id: true,
        type: true,
        quantity: true,
        beforeQuantity: true,
        afterQuantity: true,
        reason: true,
        referenceNo: true,
        createdAt: true,
        product: {
          select: {
            name: true,
            sku: true,
          },
        },
        staffMember: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.category.findMany({
      where: {
        organizationId: membership.organization.id,
        isActive: true,
      },
      select: {
        name: true,
      },
      orderBy: {
        name: "asc",
      },
      take: 50,
    }),
    prisma.brand.findMany({
      where: {
        organizationId: membership.organization.id,
        isActive: true,
      },
      select: {
        name: true,
      },
      orderBy: {
        name: "asc",
      },
      take: 50,
    }),
    prisma.supplier.findMany({
      where: {
        organizationId: membership.organization.id,
        isActive: true,
      },
      select: {
        name: true,
      },
      orderBy: {
        name: "asc",
      },
      take: 50,
    }),
  ]);

  const items = inventoryItems.map((item) => {
    const costValue = toNumber(item.product.costPrice);
    const priceValue = toNumber(item.product.sellingPrice);
    const stockValue = costValue * item.quantity;
    const retailValue = priceValue * item.quantity;

    return {
      inventoryItemId: item.id,
      productId: item.product.id,
      name: item.product.name,
      sku: item.product.sku,
      barcode: item.product.barcode,
      category: item.product.category?.name ?? "Uncategorized",
      brand: item.product.brand?.name ?? "Unbranded",
      supplier: item.product.supplier?.name ?? "No supplier",
      stock: item.quantity,
      reorderLevel: item.reorderLevel,
      cost: formatPhp(costValue),
      costValue,
      price: formatPhp(priceValue),
      priceValue,
      stockValue: formatPhp(stockValue),
      retailValue: formatPhp(retailValue),
      status: getStockStatus(item.quantity, item.reorderLevel),
    };
  });

  const totalUnits = items.reduce((sum, item) => sum + item.stock, 0);
  const stockValue = items.reduce(
    (sum, item) => sum + item.stock * item.costValue,
    0
  );
  const retailValue = items.reduce(
    (sum, item) => sum + item.stock * item.priceValue,
    0
  );
  const lowStockCount = items.filter((item) => item.status === "Low").length;
  const outOfStockCount = items.filter((item) => item.status === "Out").length;
  const categoryPressure = new Map<string, InventoryCategoryPressure>();

  for (const item of items) {
    const current = categoryPressure.get(item.category) ?? {
      label: item.category,
      skuCount: 0,
      units: 0,
      lowStockCount: 0,
      share: 0,
    };

    current.skuCount += 1;
    current.units += item.stock;
    current.lowStockCount += item.status === "Low" || item.status === "Out" ? 1 : 0;
    categoryPressure.set(item.category, current);
  }

  const maxCategoryUnits = Math.max(...[...categoryPressure.values()].map((item) => item.units), 1);

  return {
    location,
    locations: membership.locations,
    role: membership.role,
    metrics: [
      {
        label: "Units on hand",
        value: wholeNumberFormatter.format(totalUnits),
        detail: `${items.length} active SKUs`,
        icon: "units",
        tone: "bg-chart-1/10 text-chart-1",
      },
      {
        label: "Stock value",
        value: formatPhp(stockValue),
        detail: `${formatPhp(retailValue)} retail value`,
        icon: "value",
        tone: "bg-chart-2/10 text-chart-2",
      },
      {
        label: "Low stock",
        value: `${lowStockCount} SKUs`,
        detail: "At or below reorder level",
        icon: "low",
        tone: "bg-chart-3/10 text-chart-3",
      },
      {
        label: "Out of stock",
        value: `${outOfStockCount} SKUs`,
        detail: "Needs replenishment before selling",
        icon: "out",
        tone: "bg-chart-5/10 text-chart-5",
      },
    ],
    items,
    catalogReferences: {
      categories: categoryReferences.map((category) => category.name),
      brands: brandReferences.map((brand) => brand.name),
      suppliers: supplierReferences.map((supplier) => supplier.name),
    },
    categoryPressure: [...categoryPressure.values()]
      .map((category) => ({
        ...category,
        share:
          category.units > 0
            ? Math.max(8, Math.round((category.units / maxCategoryUnits) * 100))
            : 0,
      }))
      .sort((left, right) => right.lowStockCount - left.lowStockCount || right.units - left.units)
      .slice(0, 6),
    recentMovements: recentMovements.map((movement) => ({
      id: movement.id,
      productName: movement.product.name,
      sku: movement.product.sku,
      type: formatMovementType(movement.type),
      quantity: movement.quantity,
      beforeQuantity: movement.beforeQuantity,
      afterQuantity: movement.afterQuantity,
      reason: movement.reason ?? "Operational movement",
      referenceNo: movement.referenceNo ?? "No reference",
      staffMember: movement.staffMember.name,
      createdAt: timeFormatter.format(movement.createdAt),
    })),
  };
}

export async function createInventoryProduct(
  membership: CurrentMembership,
  input: CreateInventoryProductInput
) {
  const location = resolveInventoryLocation(membership, input.locationId);
  const name = input.name.trim();
  const sku = normalizeCode(input.sku);
  const barcode = normalizeNullableText(input.barcode);
  const categoryName = normalizeNullableText(input.categoryName);
  const brandName = normalizeNullableText(input.brandName);
  const supplierName = normalizeNullableText(input.supplierName);
  const costPriceCents = toCents(input.costPrice);
  const sellingPriceCents = toCents(input.sellingPrice);
  const openingQuantity = Math.trunc(input.openingQuantity);
  const reorderLevel = Math.trunc(input.reorderLevel);

  if (name.length < 2) {
    throw new InventoryError("BAD_REQUEST", "Product name is too short.");
  }

  if (sku.length < 2) {
    throw new InventoryError("BAD_REQUEST", "SKU is too short.");
  }

  if (costPriceCents < 0) {
    throw new InventoryError("BAD_REQUEST", "Cost price cannot be negative.");
  }

  if (sellingPriceCents <= 0) {
    throw new InventoryError("BAD_REQUEST", "Selling price must be greater than zero.");
  }

  if (sellingPriceCents < costPriceCents) {
    throw new InventoryError("BAD_REQUEST", "Selling price cannot be below cost.");
  }

  if (!Number.isInteger(input.openingQuantity) || openingQuantity < 0) {
    throw new InventoryError("BAD_REQUEST", "Opening quantity must be a whole number.");
  }

  if (!Number.isInteger(input.reorderLevel) || reorderLevel < 0) {
    throw new InventoryError("BAD_REQUEST", "Reorder level must be a whole number.");
  }

  const prisma = getPrisma();
  const existingProduct = await prisma.product.findFirst({
    where: {
      organizationId: membership.organization.id,
      OR: [
        { sku },
        barcode ? { barcode } : undefined,
      ].filter((item): item is { sku: string } | { barcode: string } =>
        Boolean(item)
      ),
    },
    select: {
      name: true,
      sku: true,
      barcode: true,
    },
  });

  if (existingProduct) {
    const matchingCode =
      existingProduct.sku === sku ? `SKU ${sku}` : `barcode ${barcode}`;

    throw new InventoryError(
      "CONFLICT",
      `${existingProduct.name} already uses ${matchingCode}.`
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const categoryId = await resolveCategoryId(
        tx,
        membership.organization.id,
        categoryName
      );
      const brandId = await resolveBrandId(
        tx,
        membership.organization.id,
        brandName
      );
      const supplierId = await resolveSupplierId(
        tx,
        membership.organization.id,
        supplierName
      );
      const product = await tx.product.create({
        data: {
          organizationId: membership.organization.id,
          name,
          sku,
          barcode,
          costPrice: money(costPriceCents),
          sellingPrice: money(sellingPriceCents),
          status: ProductStatus.ACTIVE,
          categoryId,
          brandId,
          supplierId,
        },
        select: {
          id: true,
          name: true,
          sku: true,
        },
      });
      const inventoryItem = await tx.inventoryItem.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          productId: product.id,
          quantity: openingQuantity,
          reorderLevel,
        },
        select: {
          id: true,
        },
      });

      if (openingQuantity > 0) {
        const adjustment = await tx.inventoryAdjustment.create({
          data: {
            organizationId: membership.organization.id,
            inventoryItemId: inventoryItem.id,
            staffMemberId: membership.user.id,
            quantityDelta: openingQuantity,
            beforeQuantity: 0,
            afterQuantity: openingQuantity,
            reason: "Opening stock",
          },
          select: {
            id: true,
          },
        });

        await tx.inventoryMovement.create({
          data: {
            organizationId: membership.organization.id,
            locationId: location.id,
            inventoryItemId: inventoryItem.id,
            productId: product.id,
            staffMemberId: membership.user.id,
            type: InventoryMovementType.ADJUSTMENT,
            quantity: openingQuantity,
            beforeQuantity: 0,
            afterQuantity: openingQuantity,
            reason: "Opening stock",
            referenceId: adjustment.id,
            referenceNo: `OPEN-${product.sku}`,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId: membership.organization.id,
          userId: membership.user.id,
          action: "CREATE",
          entity: "Product",
          entityId: product.id,
          description: `Created product ${product.name}.`,
          metadata: {
            sku: product.sku,
            locationId: location.id,
            openingQuantity,
            reorderLevel,
          },
        },
      });

      return {
        id: product.id,
        inventoryItemId: inventoryItem.id,
        name: product.name,
        sku: product.sku,
        locationName: location.name,
        openingQuantity,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}

export async function recordInventoryAdjustment(
  membership: CurrentMembership,
  input: RecordInventoryAdjustmentInput
) {
  const location = resolveInventoryLocation(membership, input.locationId);
  const quantityDelta = Math.trunc(input.quantityDelta);
  const reason = input.reason.trim();

  if (!Number.isInteger(input.quantityDelta) || quantityDelta === 0) {
    throw new InventoryError("BAD_REQUEST", "Adjustment quantity must be a non-zero whole number.");
  }

  if (reason.length < 3) {
    throw new InventoryError("BAD_REQUEST", "Add a clear adjustment reason.");
  }

  const prisma = getPrisma();

  return prisma.$transaction(
    async (tx) => {
      const inventoryItem = await tx.inventoryItem.findFirst({
        where: {
          id: input.inventoryItemId,
          organizationId: membership.organization.id,
          locationId: location.id,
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

      if (!inventoryItem) {
        throw new InventoryError("NOT_FOUND", "Inventory item was not found at this location.");
      }

      const afterQuantity = inventoryItem.quantity + quantityDelta;

      if (afterQuantity < 0) {
        throw new InventoryError("BAD_REQUEST", "Adjustment cannot make stock negative.");
      }

      const updated = await tx.inventoryItem.updateMany({
        where: {
          id: inventoryItem.id,
          quantity: inventoryItem.quantity,
        },
        data: {
          quantity: {
            increment: quantityDelta,
          },
        },
      });

      if (updated.count !== 1) {
        throw new InventoryError("CONFLICT", "Stock changed before the adjustment was saved.");
      }

      const adjustment = await tx.inventoryAdjustment.create({
        data: {
          organizationId: membership.organization.id,
          inventoryItemId: inventoryItem.id,
          staffMemberId: membership.user.id,
          quantityDelta,
          beforeQuantity: inventoryItem.quantity,
          afterQuantity,
          reason,
        },
        select: {
          id: true,
        },
      });

      const referenceNo = `ADJ-${adjustment.id.slice(-6).toUpperCase()}`;

      await tx.inventoryMovement.create({
        data: {
          organizationId: membership.organization.id,
          locationId: location.id,
          inventoryItemId: inventoryItem.id,
          productId: inventoryItem.productId,
          staffMemberId: membership.user.id,
          type: InventoryMovementType.ADJUSTMENT,
          quantity: quantityDelta,
          beforeQuantity: inventoryItem.quantity,
          afterQuantity,
          reason,
          referenceId: adjustment.id,
          referenceNo,
        },
      });

      return {
        id: adjustment.id,
        referenceNo,
        productName: inventoryItem.product.name,
        sku: inventoryItem.product.sku,
        beforeQuantity: inventoryItem.quantity,
        afterQuantity,
        quantityDelta,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 10000,
    }
  );
}
