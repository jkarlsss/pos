import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { MembershipRole } from "@/generated/prisma/client";
import {
  getSalesWorkspaceData,
  processReturn,
  SalesError,
  voidSale,
} from "@/lib/sales/sales-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const salesViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
]);

const salesOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
]);

const locationInputSchema = z
  .object({
    locationId: z.string().optional(),
  })
  .optional();

function mapSalesError(error: unknown): never {
  if (error instanceof SalesError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const salesRouter = createTRPCRouter({
  workspace: salesViewProcedure
    .input(locationInputSchema)
    .query(async ({ ctx, input }) => {
      try {
        return await getSalesWorkspaceData(ctx.membership, input?.locationId);
      } catch (error) {
        mapSalesError(error);
      }
    }),

  voidSale: salesOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        saleId: z.string(),
        reason: z.string().trim().min(3).max(160),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await voidSale(ctx.membership, input);
      } catch (error) {
        mapSalesError(error);
      }
    }),

  processReturn: salesOperateProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        saleId: z.string(),
        reason: z.string().trim().min(3).max(160),
        items: z
          .array(
            z.object({
              saleItemId: z.string(),
              quantity: z.number().int().min(1),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await processReturn(ctx.membership, input);
      } catch (error) {
        mapSalesError(error);
      }
    }),
});
