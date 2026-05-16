import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import {
  CustomerType,
  InventoryMovementType,
  LocationType,
  MembershipRole,
  PaymentMethod,
  PaymentStatus,
  PlanCode,
  PrismaClient,
  ProductStatus,
  RegisterSessionStatus,
  SaleStatus,
  SubscriptionStatus,
} from "../generated/prisma/client";

const DEMO_ORG_SLUG = "northstar-retail";
const FULL_ACCESS_EMAIL = "kolley320@gmail.com";

type ProductSeed = {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  supplier: string;
  costPrice: string;
  sellingPrice: string;
  reorderLevel: number;
  downtown: number;
  mall: number;
  stockroom: number;
};

type SaleItemSeed = {
  sku: string;
  quantity: number;
};

type PaymentSeed = {
  method: (typeof PaymentMethod)[keyof typeof PaymentMethod];
  amount: number;
  referenceNo?: string;
};

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const products: ProductSeed[] = [
  {
    sku: "BEV-COL-1.5",
    barcode: "4800001000015",
    name: "Cola 1.5L",
    category: "Beverages",
    brand: "Everyday",
    supplier: "Pacific Trading",
    costPrice: "52.00",
    sellingPrice: "78.00",
    reorderLevel: 24,
    downtown: 20,
    mall: 32,
    stockroom: 180,
  },
  {
    sku: "DRY-RCE-5KG",
    barcode: "4800001000022",
    name: "Premium rice 5kg",
    category: "Dry Goods",
    brand: "Northstar",
    supplier: "Metro Wholesale",
    costPrice: "230.00",
    sellingPrice: "310.00",
    reorderLevel: 30,
    downtown: 23,
    mall: 38,
    stockroom: 260,
  },
  {
    sku: "SNK-CHP-BBQ",
    barcode: "4800001000039",
    name: "BBQ chips",
    category: "Snacks",
    brand: "Everyday",
    supplier: "Pacific Trading",
    costPrice: "28.00",
    sellingPrice: "42.00",
    reorderLevel: 40,
    downtown: 23,
    mall: 54,
    stockroom: 320,
  },
  {
    sku: "DRY-COF-500",
    barcode: "4800001000046",
    name: "Brew coffee beans 500g",
    category: "Dry Goods",
    brand: "Northstar",
    supplier: "Local Distributor",
    costPrice: "280.00",
    sellingPrice: "420.00",
    reorderLevel: 20,
    downtown: 62,
    mall: 28,
    stockroom: 110,
  },
  {
    sku: "HOM-LND-1KG",
    barcode: "4800001000053",
    name: "Laundry soap 1kg",
    category: "Household",
    brand: "Everyday",
    supplier: "Metro Wholesale",
    costPrice: "95.00",
    sellingPrice: "145.00",
    reorderLevel: 18,
    downtown: 48,
    mall: 22,
    stockroom: 140,
  },
  {
    sku: "STA-NBK-A5",
    barcode: "4800001000060",
    name: "A5 ruled notebook",
    category: "Stationery",
    brand: "Northstar",
    supplier: "Local Distributor",
    costPrice: "20.00",
    sellingPrice: "35.00",
    reorderLevel: 25,
    downtown: 87,
    mall: 64,
    stockroom: 210,
  },
  {
    sku: "ELE-USBC-1M",
    barcode: "4800001000077",
    name: "USB-C cable 1m",
    category: "Electronics",
    brand: "Techline",
    supplier: "Local Distributor",
    costPrice: "75.00",
    sellingPrice: "149.00",
    reorderLevel: 15,
    downtown: 21,
    mall: 19,
    stockroom: 75,
  },
  {
    sku: "BEV-WTR-500",
    barcode: "4800001000084",
    name: "Bottled water 500ml",
    category: "Beverages",
    brand: "Everyday",
    supplier: "Pacific Trading",
    costPrice: "10.00",
    sellingPrice: "18.00",
    reorderLevel: 80,
    downtown: 238,
    mall: 310,
    stockroom: 900,
  },
];

function money(value: number) {
  return value.toFixed(2);
}

function saleTime(hour: number, minute: number) {
  return new Date(Date.UTC(2026, 4, 16, hour - 8, minute));
}

async function resetDemoData() {
  const organization = await prisma.organization.findUnique({
    where: { slug: DEMO_ORG_SLUG },
    select: { id: true },
  });

  if (organization) {
    const organizationId = organization.id;

    await prisma.transferReceipt.deleteMany({
      where: { stockTransfer: { organizationId } },
    });
    await prisma.transferDispatch.deleteMany({
      where: { stockTransfer: { organizationId } },
    });
    await prisma.stockTransferItem.deleteMany({
      where: { stockTransfer: { organizationId } },
    });
    await prisma.stockTransfer.deleteMany({ where: { organizationId } });

    await prisma.receivingItem.deleteMany({
      where: { receiving: { organizationId } },
    });
    await prisma.receiving.deleteMany({ where: { organizationId } });
    await prisma.purchaseOrderItem.deleteMany({
      where: { purchaseOrder: { organizationId } },
    });
    await prisma.purchaseOrder.deleteMany({ where: { organizationId } });

    await prisma.returnItem.deleteMany({
      where: { return: { organizationId } },
    });
    await prisma.return.deleteMany({ where: { organizationId } });

    await prisma.payment.deleteMany({ where: { organizationId } });
    await prisma.saleItem.deleteMany({
      where: { sale: { organizationId } },
    });
    await prisma.sale.deleteMany({ where: { organizationId } });

    await prisma.inventoryMovement.deleteMany({ where: { organizationId } });
    await prisma.inventoryAdjustment.deleteMany({ where: { organizationId } });
    await prisma.inventoryItem.deleteMany({ where: { organizationId } });

    await prisma.registerSession.deleteMany({ where: { organizationId } });
    await prisma.register.deleteMany({ where: { organizationId } });

    await prisma.membershipLocation.deleteMany({
      where: { membership: { organizationId } },
    });
    await prisma.membership.deleteMany({ where: { organizationId } });
    await prisma.activityLog.deleteMany({ where: { organizationId } });
    await prisma.setting.deleteMany({ where: { organizationId } });
    await prisma.subscription.deleteMany({ where: { organizationId } });

    await prisma.customer.deleteMany({ where: { organizationId } });
    await prisma.product.deleteMany({ where: { organizationId } });
    await prisma.supplier.deleteMany({ where: { organizationId } });
    await prisma.brand.deleteMany({ where: { organizationId } });
    await prisma.category.deleteMany({ where: { organizationId } });
    await prisma.location.deleteMany({ where: { organizationId } });
    await prisma.organization.delete({ where: { id: organizationId } });
  }

  await prisma.user.deleteMany({
    where: {
      email: {
        in: [
          "owner@northstar.example",
          "manager@northstar.example",
          "cashier@northstar.example",
          "stock@northstar.example",
          FULL_ACCESS_EMAIL,
        ],
      },
    },
  });
}

async function main() {
  await resetDemoData();

  const organization = await prisma.organization.create({
    data: {
      name: "Northstar Retail",
      slug: DEMO_ORG_SLUG,
      subscription: {
        create: {
          plan: PlanCode.GROWTH,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEndsAt: new Date(Date.UTC(2026, 5, 16)),
        },
      },
    },
  });

  const [downtown, mall, stockroom] = await Promise.all([
    prisma.location.create({
      data: {
        organizationId: organization.id,
        name: "Downtown Flagship",
        code: "DOWNTOWN",
        type: LocationType.SELLING,
        address: "Ayala Avenue, Makati",
      },
    }),
    prisma.location.create({
      data: {
        organizationId: organization.id,
        name: "Mall Branch",
        code: "MALL",
        type: LocationType.SELLING,
        address: "Level 2, Central Mall",
      },
    }),
    prisma.location.create({
      data: {
        organizationId: organization.id,
        name: "Central Stockroom",
        code: "STOCKROOM",
        type: LocationType.STOCK_ONLY,
        address: "Warehouse Road, Pasig",
      },
    }),
  ]);

  const [owner, manager, cashier, stockClerk, fullAccessOwner] =
    await Promise.all([
      prisma.user.create({
        data: {
          clerkUserId: "demo_northstar_owner",
          name: "Jordan Lee",
          email: "owner@northstar.example",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: "demo_northstar_manager",
          name: "Ana Reyes",
          email: "manager@northstar.example",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: "demo_northstar_cashier",
          name: "Marco Lim",
          email: "cashier@northstar.example",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: "demo_northstar_stock",
          name: "Leah Cruz",
          email: "stock@northstar.example",
        },
      }),
      prisma.user.create({
        data: {
          clerkUserId: `pending:${FULL_ACCESS_EMAIL}`,
          name: "Kolley",
          email: FULL_ACCESS_EMAIL,
        },
      }),
    ]);

  const memberships = await Promise.all([
    prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: owner.id,
        role: MembershipRole.OWNER,
      },
    }),
    prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: manager.id,
        role: MembershipRole.MANAGER,
      },
    }),
    prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: cashier.id,
        role: MembershipRole.CASHIER,
      },
    }),
    prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: stockClerk.id,
        role: MembershipRole.STOCK_CLERK,
      },
    }),
    prisma.membership.create({
      data: {
        organizationId: organization.id,
        userId: fullAccessOwner.id,
        role: MembershipRole.OWNER,
      },
    }),
  ]);

  for (const membership of memberships) {
    const locationIds =
      membership.role === MembershipRole.CASHIER
        ? [downtown.id, mall.id]
        : [downtown.id, mall.id, stockroom.id];

    await prisma.membershipLocation.createMany({
      data: locationIds.map((locationId) => ({
        membershipId: membership.id,
        locationId,
      })),
    });
  }

  const [registerOne, registerTwo, mallRegister] = await Promise.all([
    prisma.register.create({
      data: {
        organizationId: organization.id,
        locationId: downtown.id,
        name: "Register 01",
        code: "DOWNTOWN-01",
      },
    }),
    prisma.register.create({
      data: {
        organizationId: organization.id,
        locationId: downtown.id,
        name: "Register 02",
        code: "DOWNTOWN-02",
      },
    }),
    prisma.register.create({
      data: {
        organizationId: organization.id,
        locationId: mall.id,
        name: "Register 01",
        code: "MALL-01",
      },
    }),
  ]);

  const [sessionOne, sessionTwo] = await Promise.all([
    prisma.registerSession.create({
      data: {
        organizationId: organization.id,
        locationId: downtown.id,
        registerId: registerOne.id,
        openedById: manager.id,
        openingCash: "4000.00",
        expectedCash: "4000.00",
        status: RegisterSessionStatus.OPEN,
        openedAt: saleTime(9, 0),
      },
    }),
    prisma.registerSession.create({
      data: {
        organizationId: organization.id,
        locationId: downtown.id,
        registerId: registerTwo.id,
        openedById: cashier.id,
        openingCash: "3000.00",
        expectedCash: "3000.00",
        status: RegisterSessionStatus.OPEN,
        openedAt: saleTime(9, 15),
      },
    }),
  ]);

  await prisma.registerSession.create({
    data: {
      organizationId: organization.id,
      locationId: mall.id,
      registerId: mallRegister.id,
      openedById: cashier.id,
      closedById: manager.id,
      openingCash: "2500.00",
      expectedCash: "18420.00",
      countedCash: "18420.00",
      cashDifference: "0.00",
      status: RegisterSessionStatus.RECONCILED,
      openedAt: new Date(Date.UTC(2026, 4, 15, 1, 0)),
      reconciledAt: new Date(Date.UTC(2026, 4, 15, 10, 30)),
    },
  });

  const categoryByName = new Map<string, string>();
  const brandByName = new Map<string, string>();
  const supplierByName = new Map<string, string>();

  for (const name of [...new Set(products.map((product) => product.category))]) {
    const category = await prisma.category.create({
      data: { organizationId: organization.id, name },
    });
    categoryByName.set(name, category.id);
  }

  for (const name of [...new Set(products.map((product) => product.brand))]) {
    const brand = await prisma.brand.create({
      data: { organizationId: organization.id, name },
    });
    brandByName.set(name, brand.id);
  }

  for (const name of [...new Set(products.map((product) => product.supplier))]) {
    const supplier = await prisma.supplier.create({
      data: {
        organizationId: organization.id,
        name,
        email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`,
        phone: "+63 2 8000 0000",
        contactName: "Supplier Desk",
      },
    });
    supplierByName.set(name, supplier.id);
  }

  const productBySku = new Map<
    string,
    Awaited<ReturnType<typeof prisma.product.create>>
  >();
  const inventoryByLocationAndSku = new Map<
    string,
    Awaited<ReturnType<typeof prisma.inventoryItem.create>>
  >();
  const quantityByInventoryId = new Map<string, number>();

  for (const seed of products) {
    const product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        name: seed.name,
        sku: seed.sku,
        barcode: seed.barcode,
        costPrice: seed.costPrice,
        sellingPrice: seed.sellingPrice,
        status: ProductStatus.ACTIVE,
        categoryId: categoryByName.get(seed.category),
        brandId: brandByName.get(seed.brand),
        supplierId: supplierByName.get(seed.supplier),
      },
    });

    productBySku.set(seed.sku, product);

    for (const [location, quantity] of [
      [downtown, seed.downtown],
      [mall, seed.mall],
      [stockroom, seed.stockroom],
    ] as const) {
      const inventoryItem = await prisma.inventoryItem.create({
        data: {
          organizationId: organization.id,
          locationId: location.id,
          productId: product.id,
          quantity,
          reorderLevel: seed.reorderLevel,
        },
      });

      inventoryByLocationAndSku.set(`${location.id}:${seed.sku}`, inventoryItem);
      quantityByInventoryId.set(inventoryItem.id, quantity);
    }
  }

  const [mira, northline] = await Promise.all([
    prisma.customer.create({
      data: {
        organizationId: organization.id,
        name: "Mira Santos",
        email: "mira.santos@example.com",
        phone: "+63 917 100 2000",
        customerType: CustomerType.VIP,
        loyaltyPoints: 420,
      },
    }),
    prisma.customer.create({
      data: {
        organizationId: organization.id,
        name: "Northline Supplies",
        email: "purchasing@northline.example",
        phone: "+63 917 300 4000",
        customerType: CustomerType.REGULAR,
        loyaltyPoints: 185,
      },
    }),
  ]);

  async function createSale({
    receiptNumber,
    registerSessionId,
    cashierId,
    customerId,
    createdAt,
    items,
    payments,
  }: {
    receiptNumber: string;
    registerSessionId: string;
    cashierId: string;
    customerId?: string;
    createdAt: Date;
    items: SaleItemSeed[];
    payments: PaymentSeed[];
  }) {
    const saleItems = items.map((item) => {
      const product = productBySku.get(item.sku);
      const inventoryItem = inventoryByLocationAndSku.get(
        `${downtown.id}:${item.sku}`
      );

      if (!product || !inventoryItem) {
        throw new Error(`Missing product or inventory item for ${item.sku}.`);
      }

      const beforeQuantity = quantityByInventoryId.get(inventoryItem.id) ?? 0;
      const afterQuantity = beforeQuantity - item.quantity;
      const unitPrice = Number(product.sellingPrice);
      const unitCost = Number(product.costPrice);
      const grossAmount = unitPrice * item.quantity;
      const totalCost = unitCost * item.quantity;

      quantityByInventoryId.set(inventoryItem.id, afterQuantity);

      return {
        product,
        inventoryItem,
        quantity: item.quantity,
        beforeQuantity,
        afterQuantity,
        grossAmount,
        totalCost,
        data: {
          productId: product.id,
          inventoryItemId: inventoryItem.id,
          productName: product.name,
          sku: product.sku,
          barcode: product.barcode,
          quantity: item.quantity,
          costPrice: product.costPrice,
          sellingPrice: product.sellingPrice,
          unitPrice: product.sellingPrice,
          grossAmount: money(grossAmount),
          netAmount: money(grossAmount),
          total: money(grossAmount),
          stockBeforeSale: beforeQuantity,
          stockAfterSale: afterQuantity,
        },
      };
    });

    const subtotal = saleItems.reduce((sum, item) => sum + item.grossAmount, 0);
    const totalCost = saleItems.reduce((sum, item) => sum + item.totalCost, 0);
    const amountPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);

    const sale = await prisma.sale.create({
      data: {
        organizationId: organization.id,
        locationId: downtown.id,
        registerSessionId,
        receiptNumber,
        subtotal: money(subtotal),
        grandTotal: money(subtotal),
        totalCost: money(totalCost),
        grossProfit: money(subtotal - totalCost),
        amountPaid: money(amountPaid),
        changeAmount: money(Math.max(0, amountPaid - subtotal)),
        status: SaleStatus.COMPLETED,
        cashierId,
        customerId,
        createdAt,
        saleItems: {
          create: saleItems.map((item) => item.data),
        },
        payments: {
          create: payments.map((payment) => ({
            organizationId: organization.id,
            method: payment.method,
            amount: money(payment.amount),
            referenceNo: payment.referenceNo,
            status: PaymentStatus.PAID,
            createdAt,
          })),
        },
      },
    });

    for (const item of saleItems) {
      await prisma.inventoryItem.update({
        where: { id: item.inventoryItem.id },
        data: { quantity: item.afterQuantity },
      });

      await prisma.inventoryMovement.create({
        data: {
          organizationId: organization.id,
          locationId: downtown.id,
          inventoryItemId: item.inventoryItem.id,
          productId: item.product.id,
          staffMemberId: cashierId,
          type: InventoryMovementType.SALE,
          quantity: -item.quantity,
          beforeQuantity: item.beforeQuantity,
          afterQuantity: item.afterQuantity,
          referenceId: sale.id,
          referenceNo: receiptNumber,
          createdAt,
        },
      });
    }

    return sale;
  }

  await createSale({
    receiptNumber: "R-10482",
    registerSessionId: sessionOne.id,
    cashierId: manager.id,
    createdAt: saleTime(10, 42),
    items: [
      { sku: "BEV-COL-1.5", quantity: 2 },
      { sku: "DRY-RCE-5KG", quantity: 2 },
      { sku: "BEV-WTR-500", quantity: 8 },
      { sku: "SNK-CHP-BBQ", quantity: 4 },
    ],
    payments: [
      { method: PaymentMethod.CASH, amount: 600 },
      { method: PaymentMethod.GCASH, amount: 488 },
    ],
  });

  await createSale({
    receiptNumber: "R-10481",
    registerSessionId: sessionOne.id,
    cashierId: manager.id,
    customerId: mira.id,
    createdAt: saleTime(10, 37),
    items: [
      { sku: "ELE-USBC-1M", quantity: 2 },
      { sku: "DRY-COF-500", quantity: 4 },
      { sku: "HOM-LND-1KG", quantity: 3 },
    ],
    payments: [{ method: PaymentMethod.CARD, amount: 2413 }],
  });

  await createSale({
    receiptNumber: "R-10480",
    registerSessionId: sessionTwo.id,
    cashierId: cashier.id,
    createdAt: saleTime(10, 29),
    items: [
      { sku: "BEV-WTR-500", quantity: 20 },
      { sku: "SNK-CHP-BBQ", quantity: 5 },
      { sku: "STA-NBK-A5", quantity: 3 },
    ],
    payments: [{ method: PaymentMethod.CASH, amount: 675 }],
  });

  await createSale({
    receiptNumber: "R-10479",
    registerSessionId: sessionTwo.id,
    cashierId: cashier.id,
    customerId: northline.id,
    createdAt: saleTime(10, 18),
    items: [
      { sku: "DRY-RCE-5KG", quantity: 12 },
      { sku: "HOM-LND-1KG", quantity: 10 },
      { sku: "DRY-COF-500", quantity: 6 },
    ],
    payments: [
      {
        method: PaymentMethod.BANK_TRANSFER,
        amount: 7690,
        referenceNo: "BT-20260516-001",
      },
    ],
  });

  await Promise.all([
    prisma.registerSession.update({
      where: { id: sessionOne.id },
      data: { expectedCash: "4600.00" },
    }),
    prisma.registerSession.update({
      where: { id: sessionTwo.id },
      data: { expectedCash: "3675.00" },
    }),
  ]);

  const pacificTradingId = supplierByName.get("Pacific Trading");
  const water = productBySku.get("BEV-WTR-500");
  const cola = productBySku.get("BEV-COL-1.5");

  if (pacificTradingId && water && cola) {
    await prisma.purchaseOrder.create({
      data: {
        organizationId: organization.id,
        locationId: stockroom.id,
        poNumber: "PO-2026-0001",
        supplierId: pacificTradingId,
        userId: stockClerk.id,
        status: "ORDERED",
        subtotal: "12960.00",
        grandTotal: "12960.00",
        orderedAt: saleTime(8, 30),
        items: {
          create: [
            {
              productId: water.id,
              quantityOrdered: 600,
              unitCost: water.costPrice,
              total: "6000.00",
            },
            {
              productId: cola.id,
              quantityOrdered: 120,
              unitCost: cola.costPrice,
              total: "6240.00",
            },
          ],
        },
      },
    });
  }

  await prisma.activityLog.createMany({
    data: [
      {
        organizationId: organization.id,
        userId: owner.id,
        action: "CREATE",
        entity: "Organization",
        entityId: organization.id,
        description: "Seeded Northstar Retail demo organization.",
      },
      {
        organizationId: organization.id,
        userId: manager.id,
        action: "SALE",
        entity: "RegisterSession",
        entityId: sessionOne.id,
        description: "Opened Downtown Register 01 for daily operations.",
      },
      {
        organizationId: organization.id,
        userId: stockClerk.id,
        action: "CREATE",
        entity: "PurchaseOrder",
        description: "Created first supplier purchase order.",
      },
    ],
  });

  console.log(`Seeded ${organization.name} (${organization.slug}).`);
  console.log("Demo Clerk IDs:");
  console.log(`- owner: ${owner.clerkUserId}`);
  console.log(`- manager: ${manager.clerkUserId}`);
  console.log(`- cashier: ${cashier.clerkUserId}`);
  console.log(`- stock clerk: ${stockClerk.clerkUserId}`);
  console.log(`- full access email: ${fullAccessOwner.email}`);
  console.log(`  clerk link: ${fullAccessOwner.clerkUserId}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
