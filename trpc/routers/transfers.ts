import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { MembershipRole } from "@/generated/prisma/client";
import {
  dispatchTransfer,
  getTransfersWorkspaceData,
  receiveTransfer,
  TransfersError,
} from "@/lib/transfers/transfers-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const transfersViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.STOCK_CLERK,
]);

const transfersOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.STOCK_CLERK,
]);

const locationInputSchema = z
  .object({
    sourceLocationId: z.string().optional(),
  })
  .optional();

function mapTransfersError(error: unknown): never {
  if (error instanceof TransfersError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const transfersRouter = createTRPCRouter({
  workspace: transfersViewProcedure
    .input(locationInputSchema)
    .query(async ({ ctx, input }) => {
      try {
        return await getTransfersWorkspaceData(
          ctx.membership,
          input?.sourceLocationId
        );
      } catch (error) {
        mapTransfersError(error);
      }
    }),

  dispatch: transfersOperateProcedure
    .input(
      z.object({
        sourceLocationId: z.string().optional(),
        destinationLocationId: z.string(),
        notes: z.string().trim().max(240).optional(),
        items: z
          .array(
            z.object({
              inventoryItemId: z.string(),
              quantity: z.number().int().min(1).max(100_000),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await dispatchTransfer(ctx.membership, input);
      } catch (error) {
        mapTransfersError(error);
      }
    }),

  receive: transfersOperateProcedure
    .input(
      z.object({
        transferId: z.string(),
        notes: z.string().trim().max(240).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await receiveTransfer(ctx.membership, input);
      } catch (error) {
        mapTransfersError(error);
      }
    }),
});
