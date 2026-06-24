import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_SEATS = 12;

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

    const sessionId = await ctx.db.insert("sessions", {
      code,
      status: "lobby",
      seatCount: 8,
    });
    const userId = await ctx.db.insert("users", {
      displayName,
      sessionId,
      isStoryteller: true,
      // storyteller has no seatIndex — they are not in the circle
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
      // seatIndex left undefined — player picks their seat on the lobby screen
    });
    return { sessionId: session._id, userId };
  },
});

export const setSeatCount = mutation({
  args: { sessionId: v.id("sessions"), seatCount: v.number() },
  returns: v.null(),
  handler: async (ctx, { sessionId, seatCount }) => {
    if (seatCount < 2 || seatCount > MAX_SEATS)
      throw new Error(`Seat count must be between 2 and ${MAX_SEATS}`);

    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();

    const maxOccupied = players.reduce(
      (m, p) => Math.max(m, p.seatIndex ?? -1),
      -1,
    );

    if (seatCount <= maxOccupied)
      throw new Error("Cannot reduce below an occupied seat");

    await ctx.db.patch(sessionId, { seatCount });
    return null;
  },
});

export const claimSeat = mutation({
  args: {
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    seatIndex: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, userId, seatIndex }) => {
    const [session, user] = await Promise.all([
      ctx.db.get(sessionId),
      ctx.db.get(userId),
    ]);

    if (!session) throw new Error("Session not found");
    if (!user) throw new Error("User not found");
    if (user.isStoryteller) throw new Error("Storyteller cannot sit in the circle");
    if (user.seatIndex !== undefined) throw new Error("Already seated");
    if (seatIndex < 0 || seatIndex >= (session.seatCount ?? 8))
      throw new Error("Invalid seat index");

    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();

    if (players.some((p) => p.seatIndex === seatIndex))
      throw new Error("Seat already taken");

    await ctx.db.patch(userId, { seatIndex });
    return null;
  },
});

export const getSessionById = query({
  args: { sessionId: v.id("sessions") },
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
      seatCount: v.optional(v.number()),
    }),
    v.null(),
  ),
  handler: async (ctx, { sessionId }) => {
    return ctx.db.get(sessionId);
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
      seatIndex: v.optional(v.number()),
    }),
  ),
  handler: async (ctx, { sessionId }) => {
    return ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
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
      seatCount: v.optional(v.number()),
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
