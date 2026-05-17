import { z } from "zod";

import { MembershipRole } from "@/generated/prisma/client";
import { getReportsWorkspaceData } from "@/lib/reports/reports-service";
import { createTRPCRouter, roleProcedure } from "@/trpc/init";

const reportsViewProcedure = roleProcedure([
  MembershipRole.OWNER,
  MembershipRole.MANAGER,
]);

const reportsPeriodSchema = z.enum(["TODAY", "7D", "30D"]);

export const reportsRouter = createTRPCRouter({
  workspace: reportsViewProcedure
    .input(
      z
        .object({
          locationId: z.string().optional(),
          period: reportsPeriodSchema.optional(),
        })
        .optional()
    )
    .query(({ ctx, input }) => {
      return getReportsWorkspaceData(ctx.membership, {
        locationId: input?.locationId,
        period: input?.period,
      });
    }),
});
