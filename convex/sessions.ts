import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { customCharacterFields } from "./schema";

const sessionCustomCharacters = v.optional(
  v.array(
    v.object({
      id: v.string(),
      imageUrl: v.optional(v.string()),
      ...customCharacterFields,
    }),
  ),
);

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_SEATS = 15;

// The deviceId acts as the caller's credential: it is chosen client-side at
// join time and never returned to other players, so a userId sniffed from the
// network is not enough to impersonate someone. Returns null (instead of
// throwing) so queries degrade gracefully when a user has been kicked or the
// session was deleted.
async function getVerifiedCaller(
  ctx: QueryCtx,
  userId: Id<"users">,
  deviceId: string | undefined,
): Promise<Doc<"users"> | null> {
  const user = await ctx.db.get(userId);
  if (!user) return null;
  if (user.deviceId && user.deviceId !== deviceId) return null;
  return user;
}

function generateCode(): string {
  return Array.from(
    { length: 4 },
    () => CHARS[Math.floor(Math.random() * CHARS.length)],
  ).join("");
}

export const createSession = mutation({
  args: { displayName: v.string(), deviceId: v.optional(v.string()) },
  returns: v.object({
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    code: v.string(),
  }),
  handler: async (ctx, { displayName, deviceId }) => {
    // Clean up sessions older than 24 hours and their players
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const oldSessions = await ctx.db
      .query("sessions")
      .filter((q) => q.lt(q.field("_creationTime"), cutoff))
      .collect();
    for (const session of oldSessions) {
      const users = await ctx.db
        .query("users")
        .withIndex("by_session", (q) => q.eq("sessionId", session._id))
        .collect();
      for (const user of users) await ctx.db.delete(user._id);
      await ctx.db.delete(session._id);
    }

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
      seatCount: 5,
    });
    const userId = await ctx.db.insert("users", {
      displayName,
      sessionId,
      isStoryteller: true,
      deviceId,
    });
    return { sessionId, userId, code };
  },
});

export const joinSession = mutation({
  args: { displayName: v.string(), code: v.string(), deviceId: v.optional(v.string()) },
  returns: v.object({
    sessionId: v.id("sessions"),
    userId: v.id("users"),
  }),
  handler: async (ctx, { displayName, code, deviceId }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first();

    if (!session) throw new Error(`No session found with code "${code}"`);
    if (session.status !== "lobby")
      throw new Error("This session is not accepting new players");

    // If this device was already in the session, return the existing user
    if (deviceId) {
      const existing = await ctx.db
        .query("users")
        .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
        .filter((q) => q.eq(q.field("sessionId"), session._id))
        .first();
      if (existing) return { sessionId: session._id, userId: existing._id };
    }

    const userId = await ctx.db.insert("users", {
      displayName,
      sessionId: session._id,
      isStoryteller: false,
      deviceId,
    });
    return { sessionId: session._id, userId };
  },
});

export const setSeatCount = mutation({
  args: { sessionId: v.id("sessions"), seatCount: v.number() },
  returns: v.null(),
  handler: async (ctx, { sessionId, seatCount }) => {
    if (seatCount < 5 || seatCount > MAX_SEATS)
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

export const leaveSeat = mutation({
  args: {
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("User not found");
    if (user.seatIndex === undefined) throw new Error("Not seated");
    await ctx.db.patch(userId, { seatIndex: undefined });
    return null;
  },
});

export const getSessionById = query({
  args: {
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    deviceId: v.optional(v.string()),
  },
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
      customCharacters: sessionCustomCharacters,
    }),
    v.null(),
  ),
  handler: async (ctx, { sessionId, userId, deviceId }): Promise<Doc<"sessions"> | null> => {
    const caller = await getVerifiedCaller(ctx, userId, deviceId);
    if (!caller || caller.sessionId !== sessionId) return null;

    const session = await ctx.db.get(sessionId);
    if (!session) return null;
    if (caller.isStoryteller) return session;

    // Players never receive the bag, bluffs, or storyteller reminders
    const { bag, bluffs, playerReminders, ...visible } = session;
    return visible;
  },
});

export const setBluffs = mutation({
  args: { sessionId: v.id("sessions"), bluffs: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { sessionId, bluffs }) => {
    await ctx.db.patch(sessionId, { bluffs });
    return null;
  },
});

export const setFabled = mutation({
  args: { sessionId: v.id("sessions"), fabled: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { sessionId, fabled }) => {
    await ctx.db.patch(sessionId, { fabled });
    return null;
  },
});

export const switchToDay = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session || session.status !== "active") throw new Error("Session not active");
    if (session.phase !== "night") throw new Error("Not currently night");
    await ctx.db.patch(sessionId, { phase: "day" });
    return null;
  },
});

export const advanceToNight = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session || session.status !== "active") throw new Error("Session not active");
    if (session.phase !== "day") throw new Error("Not currently day");
    await ctx.db.patch(sessionId, { phase: "night", round: (session.round ?? 1) + 1, nominationsOpen: false });
    return null;
  },
});

export const listPlayers = query({
  args: {
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    deviceId: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id("users"),
      _creationTime: v.number(),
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
    }),
  ),
  handler: async (ctx, { sessionId, userId, deviceId }): Promise<Doc<"users">[]> => {
    const caller = await getVerifiedCaller(ctx, userId, deviceId);
    if (!caller || caller.sessionId !== sessionId) return [];

    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    if (caller.isStoryteller) return players;

    // Players see characters only once revealed (or their own), and never
    // deviceIds or the storyteller's markedForDeath flag
    return players.map((p) => ({
      _id: p._id,
      _creationTime: p._creationTime,
      displayName: p.displayName,
      sessionId: p.sessionId,
      isStoryteller: p.isStoryteller,
      seatIndex: p.seatIndex,
      character: p._id === caller._id || p.isRevealed ? p.character : undefined,
      isDead: p.isDead,
      isRevealed: p.isRevealed,
      ghostVoteUsed: p.ghostVoteUsed,
      isSeatFiller: p.isSeatFiller,
    }));
  },
});

export const revealPlayer = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await ctx.db.patch(userId, { isRevealed: true });
    return null;
  },
});

export const revealAll = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    for (const player of players) {
      if (!player.isStoryteller && player.character) {
        await ctx.db.patch(player._id, { isRevealed: true });
      }
    }
    return null;
  },
});

export const findActiveSession = query({
  args: { deviceId: v.string() },
  returns: v.union(
    v.object({
      sessionId: v.id("sessions"),
      userId: v.id("users"),
      code: v.string(),
      role: v.union(v.literal("storyteller"), v.literal("player")),
      displayName: v.string(),
    }),
    v.null(),
  ),
  handler: async (ctx, { deviceId }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_device", (q) => q.eq("deviceId", deviceId))
      .order("desc")
      .first();

    if (!user) return null;

    const session = await ctx.db.get(user.sessionId);
    if (!session || session.status === "ended") return null;

    return {
      sessionId: user.sessionId,
      userId: user._id,
      code: session.code,
      role: user.isStoryteller ? ("storyteller" as const) : ("player" as const),
      displayName: user.displayName,
    };
  },
});

export const leaveSession = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) return null;

    if (user.isStoryteller) {
      const users = await ctx.db
        .query("users")
        .withIndex("by_session", (q) => q.eq("sessionId", user.sessionId))
        .collect();
      for (const u of users) await ctx.db.delete(u._id);
      await ctx.db.delete(user.sessionId);
    } else {
      await ctx.db.delete(userId);
    }
    return null;
  },
});

export const setScript = mutation({
  args: {
    sessionId: v.id("sessions"),
    script: v.array(v.string()),
    scriptName: v.optional(v.string()),
    scriptAuthor: v.optional(v.string()),
    customCharacters: sessionCustomCharacters,
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, script, scriptName, scriptAuthor, customCharacters }) => {
    const scriptSet = new Set(script);
    await ctx.db.patch(sessionId, {
      script,
      scriptName,
      scriptAuthor,
      customCharacters: customCharacters?.filter((c) => scriptSet.has(c.id)),
    });
    return null;
  },
});

export const startGame = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.status !== "lobby") throw new Error("Game already started");

    const bag = [...(session.bag ?? [])];
    if (bag.length === 0) throw new Error("Bag is empty");

    const allPlayers = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();

    const seated = allPlayers
      .filter((p) => !p.isStoryteller && p.seatIndex !== undefined)
      .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0));

    // Respect pre-assigned characters — only shuffle the remainder
    const preAssigned = new Set(seated.filter((p) => p.character).map((p) => p.character!));
    const pool = bag.filter((id) => !preAssigned.has(id));

    // Fisher-Yates shuffle on remaining pool
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    let poolIdx = 0;
    for (const player of seated) {
      if (!player.character) {
        if (poolIdx < pool.length) {
          await ctx.db.patch(player._id, { character: pool[poolIdx++] });
        }
      }
    }

    await ctx.db.patch(sessionId, { status: "active", phase: "night", round: 1 });
    return null;
  },
});

export const setPlayerCharacter = mutation({
  args: { userId: v.id("users"), characterId: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { userId, characterId }) => {
    await ctx.db.patch(userId, { character: characterId });
    return null;
  },
});

export const kickPlayer = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user || user.isStoryteller) return null;
    await ctx.db.delete(userId);
    return null;
  },
});

export const setPlayerDead = mutation({
  args: { userId: v.id("users"), isDead: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, isDead }) => {
    await ctx.db.patch(userId, { isDead });
    return null;
  },
});

export const setMarkedForDeath = mutation({
  args: { userId: v.id("users"), markedForDeath: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, markedForDeath }) => {
    await ctx.db.patch(userId, { markedForDeath });
    return null;
  },
});

export const setGhostVoteUsed = mutation({
  args: { userId: v.id("users"), ghostVoteUsed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, ghostVoteUsed }) => {
    await ctx.db.patch(userId, { ghostVoteUsed });
    return null;
  },
});

export const sendMessage = mutation({
  args: {
    sessionId: v.id("sessions"),
    toUserId: v.id("users"),
    text: v.string(),
    fromUserId: v.optional(v.id("users")),
    characterIds: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, toUserId, text, fromUserId, characterIds }) => {
    await ctx.db.insert("messages", { sessionId, toUserId, text, fromUserId, characterIds });
    return null;
  },
});

export const sendPointMessage = mutation({
  args: {
    sessionId: v.id("sessions"),
    toUserId: v.id("users"),
    seatNumbers: v.array(v.number()),
    text: v.string(),
    fromUserId: v.optional(v.id("users")),
    characterIds: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, toUserId, seatNumbers, text, fromUserId, characterIds }) => {
    await ctx.db.insert("messages", {
      sessionId,
      toUserId,
      text,
      type: "point",
      seatNumbers,
      fromUserId,
      characterIds,
    });
    return null;
  },
});

export const sendTokenReveal = mutation({
  args: {
    sessionId: v.id("sessions"),
    toUserId: v.id("users"),
    characterId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, toUserId, characterId }) => {
    await ctx.db.insert("messages", {
      sessionId,
      toUserId,
      text: "",
      type: "token",
      characterId,
    });
    return null;
  },
});

const MESSAGE_TYPE = v.optional(
  v.union(v.literal("text"), v.literal("token"), v.literal("point")),
);

export const getMyMessages = query({
  args: { userId: v.id("users"), deviceId: v.optional(v.string()) },
  returns: v.array(
    v.object({
      _id: v.id("messages"),
      _creationTime: v.number(),
      sessionId: v.id("sessions"),
      toUserId: v.id("users"),
      text: v.string(),
      acknowledged: v.optional(v.boolean()),
      type: MESSAGE_TYPE,
      characterId: v.optional(v.string()),
      characterIds: v.optional(v.array(v.string())),
      seatNumbers: v.optional(v.array(v.number())),
      fromUserId: v.optional(v.id("users")),
      fromPlayerName: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { userId, deviceId }) => {
    const caller = await getVerifiedCaller(ctx, userId, deviceId);
    if (!caller) return [];

    const msgs = await ctx.db
      .query("messages")
      .withIndex("by_recipient", (q) => q.eq("toUserId", userId))
      .filter((q) => q.neq(q.field("acknowledged"), true))
      .collect();
    return Promise.all(
      msgs.map(async (m) => {
        const fromUser = m.fromUserId ? await ctx.db.get(m.fromUserId) : null;
        return { ...m, fromPlayerName: fromUser?.displayName };
      }),
    );
  },
});

export const acknowledgeMessage = mutation({
  args: { messageId: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, { messageId }) => {
    await ctx.db.patch(messageId, { acknowledged: true });
    return null;
  },
});

export const dismissMessage = mutation({
  args: { messageId: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, { messageId }) => {
    await ctx.db.delete(messageId);
    return null;
  },
});

export const getSessionMessages = query({
  args: {
    sessionId: v.id("sessions"),
    userId: v.id("users"),
    deviceId: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id("messages"),
      _creationTime: v.number(),
      sessionId: v.id("sessions"),
      toUserId: v.id("users"),
      text: v.string(),
      acknowledged: v.optional(v.boolean()),
      type: MESSAGE_TYPE,
      characterId: v.optional(v.string()),
      characterIds: v.optional(v.array(v.string())),
      seatNumbers: v.optional(v.array(v.number())),
      fromUserId: v.optional(v.id("users")),
      playerName: v.string(),
      fromPlayerName: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { sessionId, userId, deviceId }) => {
    const caller = await getVerifiedCaller(ctx, userId, deviceId);
    if (!caller || caller.sessionId !== sessionId || !caller.isStoryteller)
      return [];

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .order("desc")
      .collect();
    return Promise.all(
      messages.map(async (m) => {
        const [toUser, fromUser] = await Promise.all([
          ctx.db.get(m.toUserId),
          m.fromUserId ? ctx.db.get(m.fromUserId) : null,
        ]);
        return {
          ...m,
          playerName: toUser?.displayName ?? "Unknown",
          fromPlayerName: fromUser?.displayName,
        };
      }),
    );
  },
});

export const addSeatFiller = mutation({
  args: {
    sessionId: v.id("sessions"),
    displayName: v.string(),
    seatIndex: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, displayName, seatIndex }) => {
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (seatIndex < 0 || seatIndex >= (session.seatCount ?? 5))
      throw new Error("Invalid seat index");

    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    if (players.some((p) => p.seatIndex === seatIndex))
      throw new Error("Seat already taken");

    await ctx.db.insert("users", { displayName, sessionId, isStoryteller: false, seatIndex, isSeatFiller: true });
    return null;
  },
});

export const setBag = mutation({
  args: {
    sessionId: v.id("sessions"),
    bag: v.array(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, bag }) => {
    await ctx.db.patch(sessionId, { bag });
    return null;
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
      script: v.optional(v.array(v.string())),
      scriptName: v.optional(v.string()),
      scriptAuthor: v.optional(v.string()),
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

export const resetGame = mutation({
  args: { sessionId: v.id("sessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");

    // Reset session state but keep script, bag, bluffs, fabled, seatCount
    await ctx.db.patch(sessionId, {
      status: "lobby",
      phase: undefined,
      round: undefined,
      nominationsOpen: undefined,
      playerReminders: undefined,
    });

    // Clear character assignments, dead/revealed flags from all players
    const players = await ctx.db
      .query("users")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    for (const player of players) {
      await ctx.db.patch(player._id, {
        character: undefined,
        isDead: undefined,
        isRevealed: undefined,
        markedForDeath: undefined,
        ghostVoteUsed: undefined,
      });
    }

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect();
    for (const message of messages) await ctx.db.delete(message._id);

    return null;
  },
});

export const setNominationsOpen = mutation({
  args: { sessionId: v.id("sessions"), open: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { sessionId, open }) => {
    await ctx.db.patch(sessionId, { nominationsOpen: open });
    return null;
  },
});

export const addPlayerReminder = mutation({
  args: {
    sessionId: v.id("sessions"),
    targetUserId: v.string(),
    text: v.string(),
    characterId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, targetUserId, text, characterId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    const existing = session.playerReminders ?? [];
    await ctx.db.patch(sessionId, {
      playerReminders: [...existing, { targetUserId, text, characterId }],
    });
    return null;
  },
});

export const removePlayerReminder = mutation({
  args: {
    sessionId: v.id("sessions"),
    targetUserId: v.string(),
    text: v.string(),
    characterId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionId, targetUserId, text, characterId }) => {
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Session not found");
    const existing = session.playerReminders ?? [];
    let removed = false;
    const next = existing.filter((r) => {
      if (!removed && r.targetUserId === targetUserId && r.text === text && r.characterId === characterId) {
        removed = true;
        return false;
      }
      return true;
    });
    await ctx.db.patch(sessionId, { playerReminders: next });
    return null;
  },
});
