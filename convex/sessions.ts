import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(): string {
  return Array.from(
    { length: 4 },
    () => CHARS[Math.floor(Math.random() * CHARS.length)],
  ).join("");
}

export const createSession = mutation({
  args: { displayName: v.string() },
  returns: v.object({
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    code: v.string(),
  }),
  handler: async (ctx, { displayName }) => {
    let code: string;
    do {
      code = generateCode();
    } while (
      await ctx.db
        .query("sessions")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first()
    );

    const sessionId = await ctx.db.insert("sessions", { code, status: "lobby" });
    const userId = await ctx.db.insert("users", {
      displayName,
      sessionId,
      isStoryteller: true,
    });
    return { sessionId, userId, code };
  },
});

export const joinSession = mutation({
  args: { displayName: v.string(), code: v.string() },
  returns: v.object({
    sessionId: v.id("sessions"),
    userId: v.id("users"),
  }),
  handler: async (ctx, { displayName, code }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first();

    if (!session) throw new Error(`No session found with code "${code}"`);
    if (session.status !== "lobby")
      throw new Error("This session is not accepting new players");

    const userId = await ctx.db.insert("users", {
      displayName,
      sessionId: session._id,
      isStoryteller: false,
    });
    return { sessionId: session._id, userId };
  },
});

export const getSession = query({
  args: { code: v.string() },
  returns: v.union(
    v.object({
      _id: v.id("sessions"),
      _creationTime: v.number(),
      code: v.string(),
      status: v.union(
        v.literal("lobby"),
        v.literal("active"),
        v.literal("ended"),
      ),
    }),
    v.null(),
  ),
  handler: async (ctx, { code }) => {
    return ctx.db
      .query("sessions")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first();
  },
});

export const listPlayers = query({
  args: { sessionId: v.id("sessions") },
  returns: v.array(
    v.object({
      _id: v.id("users"),
      _creationTime: v.number(),
      displayName: v.string(),
      sessionId: v.id("sessions"),
      isStoryteller: v.boolean(),
    }),
  ),
  handler: async (ctx, { sessionId }) => {
    return ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
  },
});
