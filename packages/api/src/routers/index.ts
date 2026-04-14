import { protectedProcedure, publicProcedure, router } from "../index.js";
import { lendingRouter } from "./lending.js";

export const appRouter = router({
  healthCheck: publicProcedure.query(() => {
    return "OK";
  }),
  privateData: protectedProcedure.query(({ ctx }) => {
    return {
      message: "This is private",
      user: ctx.session.user,
    };
  }),
  lending: lendingRouter,
});
export type AppRouter = typeof appRouter;
