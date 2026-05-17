import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { MembershipRole, PaymentMethod } from "@/generated/prisma/client";
import {
  closeRegisterSession,
  completeSale,
  getSaleWorkspaceData,
  openRegisterSession,
  PosError,
} from "@/lib/pos/pos-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const sellProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
]);

const paymentMethodSchema = z.enum([
  PaymentMethod.CASH,
  PaymentMethod.GCASH,
  PaymentMethod.MAYA,
  PaymentMethod.CARD,
  PaymentMethod.BANK_TRANSFER,
]);

const locationInputSchema = z
  .object({
    locationId: z.string().optional(),
  })
  .optional();

function mapPosError(error: unknown): never {
  if (error instanceof PosError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const posRouter = createTRPCRouter({
  saleContext: sellProcedure.input(locationInputSchema).query(async ({ ctx, input }) => {
    try {
      return await getSaleWorkspaceData(ctx.membership, input?.locationId);
    } catch (error) {
      mapPosError(error);
    }
  }),

  openRegister: sellProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        registerId: z.string(),
        openingCash: z.number().min(0),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await openRegisterSession(ctx.membership, input);
      } catch (error) {
        mapPosError(error);
      }
    }),

  closeRegister: sellProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        registerSessionId: z.string(),
        countedCash: z.number().min(0),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await closeRegisterSession(ctx.membership, input);
      } catch (error) {
        mapPosError(error);
      }
    }),

  completeSale: sellProcedure
    .input(
      z.object({
        locationId: z.string().optional(),
        registerSessionId: z.string(),
        customerId: z.string().nullable().optional(),
        payment: z.object({
          method: paymentMethodSchema,
          amount: z.number().positive(),
          referenceNo: z.string().nullable().optional(),
        }),
        items: z
          .array(
            z.object({
              inventoryItemId: z.string(),
              quantity: z.number().int().min(1),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await completeSale(ctx.membership, input);
      } catch (error) {
        mapPosError(error);
      }
    }),
});
