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
  }).index("by_code", ["code"]),

  users: defineTable({
    displayName: v.string(),
    sessionId: v.id("sessions"),
    isStoryteller: v.boolean(),
  }).index("by_session", ["sessionId"]),
});
