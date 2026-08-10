import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const customCharacterFields = {
  name: v.string(),
  team: v.union(
    v.literal("townsfolk"),
    v.literal("outsider"),
    v.literal("minion"),
    v.literal("demon"),
    v.literal("traveller"),
  ),
  ability: v.string(),
  flavor: v.optional(v.string()),
  setup: v.optional(v.boolean()),
  firstNightReminder: v.optional(v.string()),
  otherNightReminder: v.optional(v.string()),
  reminders: v.optional(v.array(v.string())),
};

export default defineSchema({
  sessions: defineTable({
    code: v.string(),
    status: v.union(
      v.literal("lobby"),
      v.literal("active"),
      v.literal("ended"),
    ),
    seatCount: v.optional(v.number()),
    script: v.optional(v.array(v.string())),
    scriptName: v.optional(v.string()),
    scriptAuthor: v.optional(v.string()),
    bag: v.optional(v.array(v.string())),
    phase: v.optional(v.union(v.literal("night"), v.literal("day"))),
    round: v.optional(v.number()),
    bluffs: v.optional(v.array(v.string())),
    fabled: v.optional(v.array(v.string())),
    nominationsOpen: v.optional(v.boolean()),
    playerReminders: v.optional(v.array(v.object({
      targetUserId: v.string(),
      text: v.string(),
      characterId: v.string(),
    }))),
    // Definitions for custom characters referenced by this session's script,
    // copied in at setScript time so every client can render them. imageUrl is
    // the resolved storage URL so players don't need access to the creator's
    // storage id.
    customCharacters: v.optional(v.array(v.object({
      id: v.string(),
      imageUrl: v.optional(v.string()),
      ...customCharacterFields,
    }))),
  }).index("by_code", ["code"]),

  messages: defineTable({
    sessionId: v.id("sessions"),
    toUserId: v.id("users"),
    text: v.string(),
    acknowledged: v.optional(v.boolean()),
    type: v.optional(v.union(v.literal("text"), v.literal("token"), v.literal("point"))),
    characterId: v.optional(v.string()),
    characterIds: v.optional(v.array(v.string())),
    seatNumbers: v.optional(v.array(v.number())),
    fromUserId: v.optional(v.id("users")),
  }).index("by_recipient", ["toUserId"])
    .index("by_session", ["sessionId"]),

  customCharacters: defineTable({
    deviceId: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    ...customCharacterFields,
  }).index("by_device", ["deviceId"]),

  users: defineTable({
    displayName: v.string(),
    sessionId: v.id("sessions"),
    isStoryteller: v.boolean(),
    seatIndex: v.optional(v.number()),
    deviceId: v.optional(v.string()),
    character: v.optional(v.string()),
    isDead: v.optional(v.boolean()),
    isRevealed: v.optional(v.boolean()),
    markedForDeath: v.optional(v.boolean()),
    ghostVoteUsed: v.optional(v.boolean()),
    isSeatFiller: v.optional(v.boolean()),
  }).index("by_session", ["sessionId"])
    .index("by_device", ["deviceId"]),
});
