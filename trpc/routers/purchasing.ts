import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { MembershipRole } from "@/generated/prisma/client";
import {
  createPurchaseOrder,
  createSupplier,
  getPurchasingWorkspaceData,
  postReceiving,
  PurchasingError,
} from "@/lib/purchasing/purchasing-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const purchasingViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.STOCK_CLERK,
]);

const purchasingOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.STOCK_CLERK,
]);

const locationInputSchema = z
  .object({
    locationId: z.string().optional(),
  })
  .optional();

function mapPurchasingError(error: unknown): never {
  if (error instanceof PurchasingError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const purchasingRouter = createTRPCRouter({
  workspace: purchasingViewProcedure
    .input(locationInputSchema)
    .query(async ({ ctx, input }) => {
      try {
        return await getPurchasingWorkspaceData(
          ctx.membership,
          input?.locationId
        );
      } catch (error) {
        mapPurchasingError(error);
      }
    }),

  createSupplier: purchasingOperateProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120),
        contactName: z.string().trim().max(120).nullable().optional(),
        email: z.string().trim().email().nullable().optional(),
        phone: z.string().trim().min(5).max(40).nullable().optional(),
        address: z.string().trim().max(240).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createSupplier(ctx.membership, input);
      } catch (error) {
        mapPurchasingError(error);
      }
    }),

  createOrder: purchasingOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        supplierId: z.string(),
        items: z
          .array(
            z.object({
              productId: z.string(),
              quantityOrdered: z.number().int().min(1).max(100_000),
              unitCost: z.number().positive().max(10_000_000),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createPurchaseOrder(ctx.membership, input);
      } catch (error) {
        mapPurchasingError(error);
      }
    }),

  postReceiving: purchasingOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        purchaseOrderId: z.string(),
        notes: z.string().trim().max(240).optional(),
        items: z
          .array(
            z.object({
              purchaseOrderItemId: z.string(),
              quantityReceived: z.number().int().min(1).max(100_000),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await postReceiving(ctx.membership, input);
      } catch (error) {
        mapPurchasingError(error);
      }
    }),
});
