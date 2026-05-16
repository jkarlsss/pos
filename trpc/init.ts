import { TRPCError, initTRPC } from "@trpc/server";
import { cache } from "react";

import type { MembershipRole } from "@/generated/prisma/client";
import {
  getCurrentMembership,
  hasMembershipRole,
} from "@/lib/auth/current-membership";
import { getPrisma } from "@/lib/prisma";

export const createTRPCContext = cache(async () => {
  const currentMembership = await getCurrentMembership();

  return {
    prisma: getPrisma(),
    currentMembership,
    membership:
      currentMembership.status === "active"
        ? currentMembership.membership
        : null,
  };
});

type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<TRPCContext>().create();

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;

export const protectedProcedure = baseProcedure.use(({ ctx, next }) => {
  if (ctx.currentMembership.status === "unauthenticated") {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Sign in before accessing the POS.",
    });
  }

  if (!ctx.membership) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "No active organization membership was found.",
    });
  }

  return next({
    ctx: {
      ...ctx,
      membership: ctx.membership,
    },
  });
});

export function roleProcedure(roles: MembershipRole[]) {
  return protectedProcedure.use(({ ctx, next }) => {
    if (!hasMembershipRole(ctx.membership, roles)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Your role cannot perform this action.",
      });
    }

    return next();
  });
}
