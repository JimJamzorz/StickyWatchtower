import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CHARACTER_MAP, CHARACTERS, NIGHT_MESSAGES, NIGHT_ORDER } from '@/constants/characters';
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
  bluffs: string[];
  onSendToken: (playerId: string, characterId: string) => void;
  onSendCharacters: (playerId: string, characterIds: string[]) => void;
  onSendPoint: (playerId: string, seatNumbers: number[], text: string) => void;
  onMessage: (player: Player, defaultMessage?: string) => void;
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
  bluffs,
  onSendToken,
  onSendCharacters,
  onSendPoint,
  onMessage,
  onSwitchToDay,
  round,
  colors,
  colorScheme,
}: Props) {
  const [clearedIds, setClearedIds] = useState<Set<string>>(new Set());
  const [clearedReminderIds, setClearedReminderIds] = useState<Set<string>>(new Set());
  // Minion wake tracking
  const [sentMinionDemon, setSentMinionDemon] = useState<Set<string>>(new Set());
  const [sentMinionSiblings, setSentMinionSiblings] = useState<Set<string>>(new Set());
  const [clearedMinionWake, setClearedMinionWake] = useState<Set<string>>(new Set());
  const [sentDemonMinions, setSentDemonMinions] = useState(false);
  const [sentDemonBluffs, setSentDemonBluffs] = useState(false);
  const [clearedDemonWake, setClearedDemonWake] = useState(false);

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';
  const sectionBg = colorScheme === 'dark' ? '#1e2123' : '#ebebeb';
  const MINION_COLOR = '#F97316';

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

  // Minion wake — only on first night
  const demonPlayers = round === 1
    ? seated.filter((p) => CHARACTER_MAP.get(p.character ?? '')?.team === 'demon')
    : [];
  const demonPlayer = demonPlayers[0];
  const minionPlayers = round === 1
    ? seated.filter((p) => CHARACTER_MAP.get(p.character ?? '')?.team === 'minion')
    : [];
  const demonCharId = demonPlayer?.character;

  const demonSeatNumbers = demonPlayers.map((p) => p.seatIndex ?? 0);
  const demonNames = demonPlayers.length === 0
    ? 'Unknown'
    : demonPlayers.map((p) => p.displayName).join(' & ');

  const minionSeatNumbers = minionPlayers.map((p) => p.seatIndex ?? 0);
  const minionNames = minionPlayers.map((p) => p.displayName).join(' & ');

  const visibleMinionRows = minionPlayers.filter((p) => !clearedMinionWake.has(p._id));
  const showDemonRow = !!demonPlayer && !clearedDemonWake;
  const showMinionWakeSection =
    round === 1 && (visibleMinionRows.length > 0 || showDemonRow);

  // Night reminders
  const reminderItems = CHARACTERS.flatMap((c) => {
    const reminder = round === 1 ? c.firstNightReminder : c.otherNightReminder;
    if (!reminder) return [];
    const player = seated.find((p) => p.character === c.id);
    if (!player) return [];
    return [{ characterId: c.id, characterName: c.name, ability: c.ability, reminderText: reminder, player, nightOrder: NIGHT_ORDER[c.id] }];
  }).sort((a, b) => (a.nightOrder ?? Infinity) - (b.nightOrder ?? Infinity));

  const visibleReminders = reminderItems.filter((r) => !clearedReminderIds.has(r.characterId));

  if (visibleTokenRows.length === 0 && !showMinionWakeSection && visibleReminders.length === 0) {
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

      {/* ── Minion Wake ────────────────────────────────────────────── */}
      {showMinionWakeSection && (
        <>
          <View style={[styles.sectionHeader, { backgroundColor: sectionBg }]}>
            <ThemedText style={[styles.sectionTitle, { color: MINION_COLOR }]}>MINION WAKE</ThemedText>
          </View>

          {/* One row per minion: tell them who the demon is (player name + seat, no character type) */}
          {visibleMinionRows.map((minionPlayer) => {
            const isSentDemon = sentMinionDemon.has(minionPlayer._id);
            const isSentSiblings = sentMinionSiblings.has(minionPlayer._id);
            const minionToken = minionPlayer.character ? TOKEN_IMAGES[minionPlayer.character] : null;
            const minionCharName = minionPlayer.character
              ? (CHARACTER_MAP.get(minionPlayer.character)?.name ?? null)
              : null;
            const siblings = minionPlayers.filter((p) => p._id !== minionPlayer._id);
            const siblingSeats = siblings.map((p) => p.seatIndex ?? 0);
            const siblingNames = siblings.map((p) => p.displayName).join(' & ');
            return (
              <View key={minionPlayer._id} style={[styles.row, styles.rowTop, { borderBottomColor: borderColor }]}>
                <View style={styles.tokenWrap}>
                  {minionToken ? (
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    <Image source={minionToken as any} style={styles.tokenImg} />
                  ) : (
                    <View style={[styles.tokenPlaceholder, { backgroundColor: MINION_COLOR + '22' }]} />
                  )}
                </View>
                <View style={styles.info}>
                  <ThemedText style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                    {minionPlayer.displayName}
                  </ThemedText>
                  {minionCharName && (
                    <ThemedText style={[styles.charName, { color: MINION_COLOR }]} numberOfLines={1}>
                      {minionCharName}
                    </ThemedText>
                  )}
                  <ThemedText style={[styles.charName, { color: colors.icon }]} numberOfLines={1}>
                    Demon: {demonNames}
                  </ThemedText>
                  {siblings.length > 0 && (
                    <ThemedText style={[styles.charName, { color: colors.icon }]} numberOfLines={1}>
                      Minions: {siblingNames}
                    </ThemedText>
                  )}
                </View>
                <View style={styles.actionsCol}>
                  {isSentDemon ? (
                    <View style={[styles.sentBadge, { borderColor: '#10B981' }]}>
                      <ThemedText style={styles.sentText}>Demon ✓</ThemedText>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [
                        styles.msgBtn,
                        { borderColor: colors.tint, opacity: pressed ? 0.6 : 1 },
                        demonPlayers.length === 0 && styles.btnDisabled,
                      ]}
                      disabled={demonPlayers.length === 0}
                      onPress={() => {
                        const text = demonPlayers.length === 1
                          ? `${demonNames} is the Demon`
                          : `${demonNames} are the Demons`;
                        onSendPoint(minionPlayer._id, demonSeatNumbers, text);
                        setSentMinionDemon((prev) => new Set([...prev, minionPlayer._id]));
                      }}
                    >
                      <ThemedText style={[styles.btnText, { color: colors.tint }]}>Demon</ThemedText>
                    </Pressable>
                  )}
                  {siblings.length > 0 && (
                    isSentSiblings ? (
                      <View style={[styles.sentBadge, { borderColor: '#10B981' }]}>
                        <ThemedText style={styles.sentText}>Minions ✓</ThemedText>
                      </View>
                    ) : (
                      <Pressable
                        style={({ pressed }) => [
                          styles.msgBtn,
                          { borderColor: MINION_COLOR, opacity: pressed ? 0.6 : 1 },
                        ]}
                        onPress={() => {
                          const text = siblings.length === 1
                            ? `${siblingNames} is your fellow Minion`
                            : `${siblingNames} are your fellow Minions`;
                          onSendPoint(minionPlayer._id, siblingSeats, text);
                          setSentMinionSiblings((prev) => new Set([...prev, minionPlayer._id]));
                        }}
                      >
                        <ThemedText style={[styles.btnText, { color: MINION_COLOR }]}>Minions</ThemedText>
                      </Pressable>
                    )
                  )}
                  <Pressable
                    style={({ pressed }) => [styles.clearBtn, { borderColor: colors.icon, opacity: pressed ? 0.6 : 1 }]}
                    onPress={() => setClearedMinionWake((prev) => new Set([...prev, minionPlayer._id]))}
                  >
                    <ThemedText style={[styles.btnText, { color: colors.icon }]}>Clear</ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}

          {/* Demon row: one todo, two messages (minions + bluffs) */}
          {showDemonRow && (
            <View style={[styles.row, styles.rowTop, { borderBottomColor: borderColor }]}>
              <View style={styles.tokenWrap}>
                {demonCharId && TOKEN_IMAGES[demonCharId] ? (
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  <Image source={TOKEN_IMAGES[demonCharId] as any} style={styles.tokenImg} />
                ) : (
                  <View style={[styles.tokenPlaceholder, { backgroundColor: '#EF444422' }]} />
                )}
              </View>

              <View style={[styles.info, { gap: 8 }]}>
                <ThemedText style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                  {demonPlayer!.displayName}
                </ThemedText>

                {/* Minions sub-row */}
                <View style={styles.demonSubRow}>
                  <View style={styles.demonSubInfo}>
                    <ThemedText style={[styles.demonSubLabel, { color: MINION_COLOR }]}>Minions</ThemedText>
                    {minionPlayers.length > 0 ? (
                      <ThemedText style={[styles.charName, { color: colors.icon }]}>
                        {minionNames}
                      </ThemedText>
                    ) : (
                      <ThemedText style={[styles.charName, { color: colors.icon }]}>none assigned</ThemedText>
                    )}
                  </View>
                  {sentDemonMinions ? (
                    <View style={[styles.sentBadge, { borderColor: '#10B981' }]}>
                      <ThemedText style={styles.sentText}>Sent ✓</ThemedText>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [
                        styles.msgBtn,
                        { borderColor: colors.tint, opacity: pressed ? 0.6 : 1 },
                        minionPlayers.length === 0 && styles.btnDisabled,
                      ]}
                      disabled={minionPlayers.length === 0}
                      onPress={() => {
                        const text = minionPlayers.length === 1
                          ? `${minionNames} is your Minion`
                          : `${minionNames} are your Minions`;
                        onSendPoint(demonPlayer!._id, minionSeatNumbers, text);
                        setSentDemonMinions(true);
                      }}
                    >
                      <ThemedText style={[styles.btnText, { color: colors.tint }]}>Msg</ThemedText>
                    </Pressable>
                  )}
                </View>

                {/* Bluffs sub-row */}
                <View style={styles.demonSubRow}>
                  <View style={styles.demonSubInfo}>
                    <ThemedText style={[styles.demonSubLabel, { color: '#F59E0B' }]}>Bluffs</ThemedText>
                    <View style={styles.miniTokenRow}>
                      {bluffs.map((id) => {
                        const tok = TOKEN_IMAGES[id];
                        return tok ? (
                          // eslint-disable-next-line @typescript-eslint/no-explicit-any
                          <Image key={id} source={tok as any} style={styles.miniToken} />
                        ) : (
                          <View key={id} style={[styles.miniToken, { backgroundColor: '#F59E0B33', borderRadius: 12 }]} />
                        );
                      })}
                      {bluffs.length === 0 && (
                        <ThemedText style={[styles.charName, { color: colors.icon }]}>none set</ThemedText>
                      )}
                    </View>
                  </View>
                  {sentDemonBluffs ? (
                    <View style={[styles.sentBadge, { borderColor: '#10B981' }]}>
                      <ThemedText style={styles.sentText}>Sent ✓</ThemedText>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [
                        styles.msgBtn,
                        { borderColor: '#F59E0B', opacity: pressed ? 0.6 : 1 },
                        bluffs.length === 0 && styles.btnDisabled,
                      ]}
                      disabled={bluffs.length === 0}
                      onPress={() => {
                        onSendCharacters(demonPlayer!._id, bluffs);
                        setSentDemonBluffs(true);
                      }}
                    >
                      <ThemedText style={[styles.btnText, { color: '#F59E0B' }]}>Msg</ThemedText>
                    </Pressable>
                  )}
                </View>

                <Pressable
                  style={({ pressed }) => [styles.clearBtn, { borderColor: colors.icon, alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => setClearedDemonWake(true)}
                >
                  <ThemedText style={[styles.btnText, { color: colors.icon }]}>Clear</ThemedText>
                </Pressable>
              </View>
            </View>
          )}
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
          {visibleReminders.map(({ characterId, characterName, ability, reminderText, player, nightOrder }) => {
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
                  <View style={styles.charNameRow}>
                    <ThemedText style={[styles.charName, { color: colors.icon }]} numberOfLines={1}>
                      {characterName}
                    </ThemedText>
                    {nightOrder === undefined && (
                      <View style={styles.unknownOrderBadge}>
                        <ThemedText style={styles.unknownOrderText}>timing?</ThemedText>
                      </View>
                    )}
                  </View>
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
                    onPress={() => onMessage(player, NIGHT_MESSAGES[characterId])}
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

  // Demon wake sub-rows
  demonSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  demonSubInfo: {
    flex: 1,
    gap: 4,
  },
  demonSubLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  miniTokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  miniToken: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  charNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unknownOrderBadge: {
    backgroundColor: '#F59E0B22',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  unknownOrderText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#F59E0B',
    letterSpacing: 0.5,
  },
});
