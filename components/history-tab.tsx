import { Ionicons } from '@expo/vector-icons';
import { useMutation } from 'convex/react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { ThemedText } from '@/components/themed-text';
import { useCharacters } from '@/components/character-context';
import { TokenIcon } from '@/components/token-icon';
import { Colors } from '@/constants/theme';

// ─── Types ────────────────────────────────────────────────────────────────────

type Message = {
  _id: Id<'messages'>;
  _creationTime: number;
  toUserId: Id<'users'>;
  text: string;
  acknowledged?: boolean;
  type?: 'text' | 'token' | 'point';
  characterId?: string;
  characterIds?: string[];
  seatNumbers?: number[];
  fromUserId?: string;
  fromPlayerName?: string;
  playerName: string;
};

type HistoryTabProps = {
  messages: Message[];
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
  onReplay?: (msg: Message) => void;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PALETTE = [
  '#6366F1', '#10B981', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#0EA5E9',
];

function avatarColor(id: string): string {
  const h = id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  return PALETTE[h % PALETTE.length];
}

function timeAgo(ts: number): string {
  const delta = Math.floor((Date.now() - ts) / 1000);
  if (delta < 60) return 'just now';
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return `${Math.floor(delta / 86400)}d ago`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function HistoryTab({ messages, colors, colorScheme, onReplay }: HistoryTabProps) {
  const { characterMap } = useCharacters();
  const dismissMessage = useMutation(api.sessions.dismissMessage);

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';

  if (messages.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          No messages sent yet.
        </ThemedText>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.list}
    >
      {messages.map((msg) => {
        const senderName = msg.fromPlayerName ?? 'Storyteller';
        const senderInitial = senderName[0].toUpperCase();
        const senderColor = msg.fromUserId ? avatarColor(msg.fromUserId) : '#0a7ea4';

        return (
        <Pressable
          key={msg._id}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: borderColor },
            onReplay && pressed && { opacity: 0.6 },
          ]}
          onPress={onReplay ? () => onReplay(msg) : undefined}
        >
          {msg.type === 'token' && msg.characterId ? (
            <TokenIcon characterId={msg.characterId} size={34} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: senderColor }]}>
              <ThemedText style={styles.avatarInitial}>{senderInitial}</ThemedText>
            </View>
          )}

          <View style={styles.content}>
            <View style={styles.rowTop}>
              <View style={styles.nameRow}>
                <ThemedText style={[styles.senderName, { color: colors.text }]} numberOfLines={1}>
                  {senderName}
                </ThemedText>
                <Ionicons name="arrow-forward" size={11} color={colors.icon} style={styles.nameArrow} />
                <ThemedText style={[styles.recipientName, { color: colors.icon }]} numberOfLines={1}>
                  {msg.playerName}
                </ThemedText>
              </View>
              <ThemedText style={[styles.time, { color: colors.icon }]}>
                {timeAgo(msg._creationTime)}
              </ThemedText>
            </View>

            {msg.type === 'token' && msg.characterId ? (
              <ThemedText style={[styles.messageText, { color: colors.text }]}>
                Token revealed:{' '}
                <ThemedText style={{ fontWeight: '700' }}>
                  {characterMap.get(msg.characterId)?.name ?? msg.characterId}
                </ThemedText>
              </ThemedText>
            ) : msg.type === 'point' ? (
              <ThemedText style={[styles.messageText, { color: colors.text }]}>
                {'Pointed to '}
                <ThemedText style={{ fontWeight: '700' }}>
                  {msg.seatNumbers && msg.seatNumbers.length > 0
                    ? `seat${msg.seatNumbers.length > 1 ? 's' : ''} ${msg.seatNumbers.map((n) => n + 1).join(', ')}`
                    : 'no seats'}
                </ThemedText>
                {!!msg.text && (
                  <ThemedText style={{ fontWeight: '400' }}>{` — ${msg.text}`}</ThemedText>
                )}
              </ThemedText>
            ) : (
              <ThemedText style={[styles.messageText, { color: colors.text }]} numberOfLines={4}>
                {msg.text}
              </ThemedText>
            )}

            <View style={styles.statusRow}>
              {msg.acknowledged ? (
                <>
                  <Ionicons name="checkmark-circle" size={13} color="#10B981" />
                  <ThemedText style={[styles.statusText, { color: '#10B981' }]}>Seen</ThemedText>
                </>
              ) : (
                <>
                  <Ionicons name="time-outline" size={13} color={colors.icon} />
                  <ThemedText style={[styles.statusText, { color: colors.icon }]}>Pending</ThemedText>
                </>
              )}
            </View>
          </View>

          {!!onReplay && (
            <Ionicons
              name="tablet-portrait-outline"
              size={15}
              color={colors.icon}
              style={styles.replayHint}
            />
          )}

          <Pressable
            style={({ pressed }) => [styles.deleteBtn, { opacity: pressed ? 0.5 : 1 }]}
            onPress={() => dismissMessage({ messageId: msg._id })}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={16} color={colors.icon} />
          </Pressable>
        </Pressable>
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
  },
  list: {
    paddingBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  historyToken: {
    width: 36,
    height: 36,
    borderRadius: 18,
    flexShrink: 0,
    marginTop: 2,
  },
  avatarInitial: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    gap: 4,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  senderName: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  nameArrow: { flexShrink: 0 },
  recipientName: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  time: {
    fontSize: 11,
  },
  messageText: {
    fontSize: 13,
    lineHeight: 19,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  deleteBtn: {
    paddingTop: 2,
    flexShrink: 0,
  },
  replayHint: {
    marginTop: 2,
    flexShrink: 0,
  },
});
