import { z } from "zod";

import {
  baseProcedure,
  createTRPCRouter,
  protectedProcedure,
} from "../init";
import { getOperationsDashboardData } from "@/lib/dashboard/operations-dashboard";
import { posRouter } from "@/trpc/routers/pos";

export const appRouter = createTRPCRouter({
  hello: baseProcedure
    .input(
      z.object({
        text: z.string(),
      })
    )
    .query((opts) => {
      return {
        greeting: `hello ${opts.input.text}`,
      };
    }),

  viewer: protectedProcedure.query(({ ctx }) => {
    return {
      user: ctx.membership.user,
      organization: ctx.membership.organization,
      membership: {
        id: ctx.membership.id,
        role: ctx.membership.role,
      },
      locations: ctx.membership.locations,
      defaultLocation: ctx.membership.defaultLocation,
    };
  }),

  operationsDashboard: protectedProcedure.query(({ ctx }) => {
    return getOperationsDashboardData(ctx.membership);
  }),

  pos: posRouter,
});

export type AppRouter = typeof appRouter;
