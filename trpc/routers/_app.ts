import { z } from "zod";

import {
  baseProcedure,
  createTRPCRouter,
  protectedProcedure,
} from "../init";
import { customersRouter } from "@/trpc/routers/customers";
import { getOperationsDashboardData } from "@/lib/dashboard/operations-dashboard";
import { inventoryRouter } from "@/trpc/routers/inventory";
import { posRouter } from "@/trpc/routers/pos";
import { purchasingRouter } from "@/trpc/routers/purchasing";
import { reportsRouter } from "@/trpc/routers/reports";
import { salesRouter } from "@/trpc/routers/sales";
import { settingsRouter } from "@/trpc/routers/settings";
import { transfersRouter } from "@/trpc/routers/transfers";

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
  inventory: inventoryRouter,
  sales: salesRouter,
  purchasing: purchasingRouter,
  transfers: transfersRouter,
  customers: customersRouter,
  reports: reportsRouter,
  settings: settingsRouter,
});

export type AppRouter = typeof appRouter;
