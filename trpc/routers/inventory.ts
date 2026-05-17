import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { MembershipRole } from "@/generated/prisma/client";
import {
  createInventoryProduct,
  getInventoryWorkspaceData,
  InventoryError,
  recordInventoryAdjustment,
} from "@/lib/inventory/inventory-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const inventoryViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
  MembershipRole.STOCK_CLERK,
]);

const inventoryOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.STOCK_CLERK,
]);

const locationInputSchema = z
  .object({
    locationId: z.string().optional(),
  })
  .optional();

function mapInventoryError(error: unknown): never {
  if (error instanceof InventoryError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const inventoryRouter = createTRPCRouter({
  workspace: inventoryViewProcedure
    .input(locationInputSchema)
    .query(async ({ ctx, input }) => {
      try {
        return await getInventoryWorkspaceData(ctx.membership, input?.locationId);
      } catch (error) {
        mapInventoryError(error);
      }
    }),

  createProduct: inventoryOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        name: z.string().trim().min(2).max(160),
        sku: z.string().trim().min(2).max(64),
        barcode: z.string().trim().max(64).nullable().optional(),
        categoryName: z.string().trim().max(120).nullable().optional(),
        brandName: z.string().trim().max(120).nullable().optional(),
        supplierName: z.string().trim().max(160).nullable().optional(),
        costPrice: z.number().min(0).max(10_000_000),
        sellingPrice: z.number().positive().max(10_000_000),
        openingQuantity: z.number().int().min(0).max(1_000_000),
        reorderLevel: z.number().int().min(0).max(1_000_000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createInventoryProduct(ctx.membership, input);
      } catch (error) {
        mapInventoryError(error);
      }
    }),

  recordAdjustment: inventoryOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        inventoryItemId: z.string(),
        quantityDelta: z
          .number()
          .int()
          .min(-100_000)
          .max(100_000)
          .refine((value) => value !== 0, "Adjustment quantity cannot be zero."),
        reason: z.string().trim().min(3).max(160),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await recordInventoryAdjustment(ctx.membership, input);
      } catch (error) {
        mapInventoryError(error);
      }
    }),
});
