import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CHARACTER_MAP } from '@/constants/characters';
import { Colors } from '@/constants/theme';
import TOKEN_IMAGES from '@/constants/token-images';

// ─── Types ────────────────────────────────────────────────────────────────────

type Player = {
  _id: string;
  displayName: string;
  isStoryteller: boolean;
  seatIndex?: number;
  character?: string;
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
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
};

// ─── Component ────────────────────────────────────────────────────────────────

export function TodoTab({
  isGameActive,
  players,
  sentMessages,
  onSendToken,
  colors,
  colorScheme,
}: Props) {
  const [clearedIds, setClearedIds] = useState<Set<string>>(new Set());

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';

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

  const visible = seated.filter((p) => !clearedIds.has(p._id));

  if (visible.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          All done! Nothing left on the list.
        </ThemedText>
      </View>
    );
  }

  function handleClear(id: string) {
    setClearedIds((prev) => new Set([...prev, id]));
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.list}
    >
      {visible.map((player) => {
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
              <ThemedText style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                {player.displayName}
              </ThemedText>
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
                onPress={() => handleClear(player._id)}
              >
                <ThemedText style={[styles.btnText, { color: colors.icon }]}>Clear</ThemedText>
              </Pressable>
            </View>
          </View>
        );
      })}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
  playerName: { fontSize: 15, fontWeight: '700' },
  charName: { fontSize: 12, marginTop: 2 },
  actions: {
    flexDirection: 'row',
    gap: 8,
    flexShrink: 0,
  },
  sendBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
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
});
