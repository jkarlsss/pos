import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { CustomerType, MembershipRole } from "@/generated/prisma/client";
import {
  adjustLoyalty,
  createCustomer,
  CustomerError,
  getCustomersWorkspaceData,
} from "@/lib/customers/customers-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const customersViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
]);

const customersOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
]);

const loyaltyOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
]);

const customerTypeSchema = z.enum([CustomerType.REGULAR, CustomerType.VIP]);

function mapCustomerError(error: unknown): never {
  if (error instanceof CustomerError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const customersRouter = createTRPCRouter({
  workspace: customersViewProcedure.query(async ({ ctx }) => {
    try {
      return await getCustomersWorkspaceData(ctx.membership);
    } catch (error) {
      mapCustomerError(error);
    }
  }),

  create: customersOperateProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().nullable().optional(),
        phone: z.string().trim().min(5).max(40).nullable().optional(),
        address: z.string().trim().max(240).nullable().optional(),
        customerType: customerTypeSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createCustomer(ctx.membership, input);
      } catch (error) {
        mapCustomerError(error);
      }
    }),

  adjustLoyalty: loyaltyOperateProcedure
    .input(
      z.object({
        customerId: z.string(),
        pointsDelta: z.number().int().min(-100_000).max(100_000),
        reason: z.string().trim().min(3).max(160),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await adjustLoyalty(ctx.membership, input);
      } catch (error) {
        mapCustomerError(error);
      }
    }),
});
