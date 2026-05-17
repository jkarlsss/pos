import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { LocationType, MembershipRole } from "@/generated/prisma/client";
import {
  createLocation,
  createRegister,
  getSettingsWorkspaceData,
  inviteStaff,
  SettingsError,
} from "@/lib/settings/settings-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const settingsViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
]);

const settingsOperateProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
]);

const staffOperateProcedure = roleProcedure([MembershipRole.OWNER]);

const locationTypeSchema = z.enum([
  LocationType.SELLING,
  LocationType.STOCK_ONLY,
]);

const membershipRoleSchema = z.enum([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
  MembershipRole.CASHIER,
  MembershipRole.STOCK_CLERK,
]);

function mapSettingsError(error: unknown): never {
  if (error instanceof SettingsError) {
    throw new TRPCError({
      code: error.code,
      message: error.message,
    });
  }

  throw error;
}

export const settingsRouter = createTRPCRouter({
  workspace: settingsViewProcedure.query(async ({ ctx }) => {
    try {
      return await getSettingsWorkspaceData(ctx.membership);
    } catch (error) {
      mapSettingsError(error);
    }
  }),

  createLocation: settingsOperateProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120),
        code: z.string().trim().min(2).max(24),
        type: locationTypeSchema,
        address: z.string().trim().max(240).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createLocation(ctx.membership, input);
      } catch (error) {
        mapSettingsError(error);
      }
    }),

  createRegister: settingsOperateProcedure
    .input(
      z.object({
        locationId: z.string(),
        name: z.string().trim().min(2).max(120),
        code: z.string().trim().min(2).max(24),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await createRegister(ctx.membership, input);
      } catch (error) {
        mapSettingsError(error);
      }
    }),

  inviteStaff: staffOperateProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email(),
        role: membershipRoleSchema,
        locationIds: z.array(z.string()).min(1).max(20),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await inviteStaff(ctx.membership, input);
      } catch (error) {
        mapSettingsError(error);
      }
    }),
});
