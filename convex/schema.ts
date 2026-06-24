import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  sessions: defineTable({
    code: v.string(),
    status: v.union(
      v.literal("lobby"),
      v.literal("active"),
      v.literal("ended"),
    ),
    seatCount: v.optional(v.number()),
  }).index("by_code", ["code"]),

  users: defineTable({
    displayName: v.string(),
    sessionId: v.id("sessions"),
    isStoryteller: v.boolean(),
    seatIndex: v.optional(v.number()), // undefined until player picks a seat
  }).index("by_session", ["sessionId"]),
});
