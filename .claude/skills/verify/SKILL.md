---
name: verify
description: How to run and verify StickyWatchtower (Expo web + Convex) changes end-to-end.
---

# Verifying StickyWatchtower

Expo Router app backed by Convex. Dev deployment is configured in `.env.local`.

## Backend (Convex)

- Push functions: `npx convex dev --once` (deploys to the shared dev deployment — this changes the live API for any running clients).
- Drive the public API directly (same surface a snooping client sees):
  `npx convex run sessions:createSession '{"displayName":"X","deviceId":"test-device"}'`
  then `joinSession`, `claimSeat`, `setBag`, `startGame`, etc. All functions live in `convex/sessions.ts`.
- Auth model: no real auth; queries take `userId` + `deviceId` and `getVerifiedCaller` checks they match. Test both correct and mismatched deviceIds.
- Cleanup: `sessions:leaveSession` with the storyteller's userId deletes the session and all its users.

## Frontend (Expo web)

- Launch with the `expo-web` config in `.claude/launch.json` (preview_start), serves at port 8081. First bundle takes ~10s; snapshot is empty until then.
- Home screen: fill `input[placeholder="Enter your name"]`, then either fill the code input and press "Join Game", or press "Be the Storyteller".
- Buttons are RN Pressables (divs, no role=button). Click by finding the element by exact text and walking up to the ancestor with `cursor: pointer`.
- Web deviceId is a UUID persisted in localStorage under `swt_device_id`.
- The game route carries identity in the URL: `/game?sessionId=…&userId=…&code=…&role=…`.

## Gotchas

- "textShadow* deprecated" console warnings and "Cannot pipe to a closed stream" server errors are pre-existing noise, not failures.
- Storyteller vs player UI is decided client-side by the `role` URL param; server-side trust comes only from userId+deviceId.
