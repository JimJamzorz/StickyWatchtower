import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { customCharacterFields } from "./schema";

const customCharacterDoc = v.object({
  _id: v.id("customCharacters"),
  _creationTime: v.number(),
  deviceId: v.string(),
  imageStorageId: v.optional(v.id("_storage")),
  // Resolved serving URL for imageStorageId, filled in by listMine
  imageUrl: v.optional(v.string()),
  ...customCharacterFields,
});

export const listMine = query({
  args: { deviceId: v.string() },
  returns: v.array(customCharacterDoc),
  handler: async (ctx, { deviceId }) => {
    const docs = await ctx.db
      .query("customCharacters")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .collect();
    return Promise.all(
      docs.map(async (doc) => ({
        ...doc,
        imageUrl: doc.imageStorageId
          ? ((await ctx.storage.getUrl(doc.imageStorageId)) ?? undefined)
          : undefined,
      })),
    );
  },
});

// Token artwork is uploaded straight to Convex storage; the returned storage
// id is then saved on the character via create/update.
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    deviceId: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    ...customCharacterFields,
  },
  returns: v.id("customCharacters"),
  handler: async (ctx, args) => {
    if (!args.name.trim()) throw new Error("Name is required");
    if (!args.ability.trim()) throw new Error("Ability is required");
    return ctx.db.insert("customCharacters", args);
  },
});

export const update = mutation({
  args: {
    characterId: v.id("customCharacters"),
    deviceId: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    ...customCharacterFields,
  },
  returns: v.null(),
  handler: async (ctx, { characterId, deviceId, ...fields }) => {
    const existing = await ctx.db.get(characterId);
    if (!existing || existing.deviceId !== deviceId)
      throw new Error("Character not found");
    if (!fields.name.trim()) throw new Error("Name is required");
    if (!fields.ability.trim()) throw new Error("Ability is required");
    if (
      existing.imageStorageId &&
      existing.imageStorageId !== fields.imageStorageId
    ) {
      await ctx.storage.delete(existing.imageStorageId);
    }
    await ctx.db.replace(characterId, { deviceId, ...fields });
    return null;
  },
});

export const remove = mutation({
  args: { characterId: v.id("customCharacters"), deviceId: v.string() },
  returns: v.null(),
  handler: async (ctx, { characterId, deviceId }) => {
    const existing = await ctx.db.get(characterId);
    if (!existing || existing.deviceId !== deviceId)
      throw new Error("Character not found");
    if (existing.imageStorageId) await ctx.storage.delete(existing.imageStorageId);
    await ctx.db.delete(characterId);
    return null;
  },
});
