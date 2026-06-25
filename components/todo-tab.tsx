import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CHARACTER_MAP, CHARACTERS } from '@/constants/characters';
import { Colors } from '@/constants/theme';
import TOKEN_IMAGES from '@/constants/token-images';

// ─── Types ────────────────────────────────────────────────────────────────────

type Player = {
  _id: string;
  displayName: string;
  isStoryteller: boolean;
  seatIndex?: number;
  character?: string;
  isDead?: boolean;
};

type SentMessage = {
  toUserId: string;
  type?: 'text' | 'token' | 'point';
};

type Props = {
  isGameActive: boolean;
  players: Player[];
  sentMessages: SentMessage[];
  onSendToken: (playerId: string, characterId: string) => void;
  onMessage: (player: Player) => void;
  onSwitchToDay?: () => void;
  round: number;
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
};

// ─── Component ────────────────────────────────────────────────────────────────

export function TodoTab({
  isGameActive,
  players,
  sentMessages,
  onSendToken,
  onMessage,
  onSwitchToDay,
  round,
  colors,
  colorScheme,
}: Props) {
  const [clearedIds, setClearedIds] = useState<Set<string>>(new Set());
  const [clearedReminderIds, setClearedReminderIds] = useState<Set<string>>(new Set());

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';
  const sectionBg = colorScheme === 'dark' ? '#1e2123' : '#ebebeb';

  if (!isGameActive) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          Todo items will appear here once the game starts.
        </ThemedText>
      </View>
    );
  }

  const tokenSentTo = new Set(
    sentMessages.filter((m) => m.type === 'token').map((m) => m.toUserId),
  );

  const seated = players
    .filter((p) => !p.isStoryteller && p.seatIndex !== undefined)
    .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0));

  const visibleTokenRows = round === 1 ? seated.filter((p) => !clearedIds.has(p._id)) : [];

  // Night reminders — CHARACTERS array order, filtered to in-play characters
  const reminderItems = CHARACTERS.flatMap((c) => {
    const reminder = round === 1 ? c.firstNightReminder : c.otherNightReminder;
    if (!reminder) return [];
    const player = seated.find((p) => p.character === c.id);
    if (!player) return [];
    return [{ characterId: c.id, characterName: c.name, ability: c.ability, reminderText: reminder, player }];
  });

  const visibleReminders = reminderItems.filter((r) => !clearedReminderIds.has(r.characterId));

  if (visibleTokenRows.length === 0 && visibleReminders.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          All done! Nothing left on the list.
        </ThemedText>
        {onSwitchToDay && (
          <Pressable
            style={[styles.phaseBtn, { backgroundColor: '#F59E0B', marginTop: 20 }]}
            onPress={onSwitchToDay}
          >
            <ThemedText style={styles.phaseBtnText}>Switch to Day</ThemedText>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.list}
    >
      {/* ── Send Tokens ────────────────────────────────────────────── */}
      {visibleTokenRows.length > 0 && (
        <>
          <View style={[styles.sectionHeader, { backgroundColor: sectionBg }]}>
            <ThemedText style={[styles.sectionTitle, { color: colors.icon }]}>SEND TOKENS</ThemedText>
          </View>
          {visibleTokenRows.map((player) => {
            const sent = tokenSentTo.has(player._id);
            const charName = player.character
              ? (CHARACTER_MAP.get(player.character)?.name ?? null)
              : null;
            const token = player.character ? TOKEN_IMAGES[player.character] : null;

            return (
              <View key={player._id} style={[styles.row, { borderBottomColor: borderColor }]}>
                <View style={styles.tokenWrap}>
                  {token ? (
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    <Image source={token as any} style={styles.tokenImg} />
                  ) : (
                    <View style={[styles.tokenPlaceholder, { backgroundColor: colors.icon + '22' }]} />
                  )}
                </View>

                <View style={styles.info}>
                  <View style={styles.nameRow}>
                    <ThemedText style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                      {player.displayName}
                    </ThemedText>
                    {player.isDead && (
                      <ThemedText style={styles.deadBadge}>dead</ThemedText>
                    )}
                  </View>
                  {charName && (
                    <ThemedText style={[styles.charName, { color: colors.icon }]} numberOfLines={1}>
                      {charName}
                    </ThemedText>
                  )}
                </View>

                <View style={styles.actions}>
                  {sent ? (
                    <View style={[styles.sentBadge, { borderColor: '#10B981' }]}>
                      <ThemedText style={styles.sentText}>Sent ✓</ThemedText>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [
                        styles.sendBtn,
                        { backgroundColor: colors.primary },
                        !player.character && styles.btnDisabled,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                      disabled={!player.character}
                      onPress={() => player.character && onSendToken(player._id, player.character)}
                    >
                      <ThemedText style={styles.btnText}>Send</ThemedText>
                    </Pressable>
                  )}
                  <Pressable
                    style={({ pressed }) => [
                      styles.clearBtn,
                      { borderColor: colors.icon, opacity: pressed ? 0.6 : 1 },
                    ]}
                    onPress={() => setClearedIds((prev) => new Set([...prev, player._id]))}
                  >
                    <ThemedText style={[styles.btnText, { color: colors.icon }]}>Clear</ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      )}

      {/* ── Night Reminders ────────────────────────────────────────── */}
      {visibleReminders.length > 0 && (
        <>
          <View style={[styles.sectionHeader, { backgroundColor: sectionBg }]}>
            <ThemedText style={[styles.sectionTitle, { color: colors.icon }]}>
              {round === 1 ? 'FIRST NIGHT REMINDERS' : 'NIGHT REMINDERS'}
            </ThemedText>
          </View>
          {visibleReminders.map(({ characterId, characterName, ability, reminderText, player }) => {
            const token = TOKEN_IMAGES[characterId];
            return (
              <View key={characterId} style={[styles.row, styles.rowTop, { borderBottomColor: borderColor }]}>
                <View style={styles.tokenWrap}>
                  {token ? (
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    <Image source={token as any} style={styles.tokenImg} />
                  ) : (
                    <View style={[styles.tokenPlaceholder, { backgroundColor: colors.icon + '22' }]} />
                  )}
                </View>

                <View style={styles.info}>
                  <View style={styles.nameRow}>
                    <ThemedText style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                      {player.displayName}
                    </ThemedText>
                    {player.isDead && (
                      <ThemedText style={styles.deadBadge}>dead</ThemedText>
                    )}
                  </View>
                  <ThemedText style={[styles.charName, { color: colors.icon }]} numberOfLines={1}>
                    {characterName}
                  </ThemedText>
                  <ThemedText style={[styles.abilityText, { color: colors.icon }]}>
                    {ability}
                  </ThemedText>
                  <ThemedText style={[styles.reminderText, { color: colors.text }]}>
                    {reminderText}
                  </ThemedText>
                </View>

                <View style={styles.actionsCol}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.msgBtn,
                      { borderColor: colors.tint, opacity: pressed ? 0.6 : 1 },
                    ]}
                    onPress={() => onMessage(player)}
                  >
                    <ThemedText style={[styles.btnText, { color: colors.tint }]}>Msg</ThemedText>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.clearBtn,
                      { borderColor: colors.icon, opacity: pressed ? 0.6 : 1 },
                    ]}
                    onPress={() => setClearedReminderIds((prev) => new Set([...prev, characterId]))}
                  >
                    <ThemedText style={[styles.btnText, { color: colors.icon }]}>Clear</ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
  },
  list: {
    paddingBottom: 16,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTop: {
    alignItems: 'flex-start',
  },
  tokenWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    flexShrink: 0,
  },
  tokenImg: { width: 44, height: 44 },
  tokenPlaceholder: { width: 44, height: 44, borderRadius: 22 },
  info: { flex: 1 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  playerName: { fontSize: 15, fontWeight: '700' },
  deadBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#EF4444',
  },
  charName: { fontSize: 12, marginTop: 2 },
  abilityText: { fontSize: 11, lineHeight: 16, marginTop: 3, fontStyle: 'italic' },
  reminderText: { fontSize: 12, lineHeight: 17, marginTop: 4, fontWeight: '600' },
  actions: {
    flexDirection: 'row',
    gap: 8,
    flexShrink: 0,
  },
  actionsCol: {
    flexDirection: 'column',
    gap: 8,
    flexShrink: 0,
    paddingTop: 2,
  },
  sendBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  msgBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  btnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
  btnDisabled: { opacity: 0.4 },
  sentBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  sentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#10B981',
  },
  phaseBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  phaseBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
});
