import { useEffect, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery } from 'convex/react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

// ─── Layout constants ─────────────────────────────────────────────────────────

const BUBBLE = 64;
const BUBBLE_R = BUBBLE / 2;
const WRAP_W = 88;

const PALETTE = [
  '#6366F1', '#10B981', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#0EA5E9',
];

function avatarColor(id: string): string {
  const h = id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  return PALETTE[h % PALETTE.length];
}

// ─── Types ────────────────────────────────────────────────────────────────────

type PlayerRecord = {
  _id: string;
  displayName: string;
  isStoryteller: boolean;
  seatIndex?: number;
};

// ─── FilledSeat ───────────────────────────────────────────────────────────────
// Pops in with a spring scale when first mounted.

function FilledSeat({
  player,
  isMe,
  textColor,
}: {
  player: PlayerRecord;
  isMe: boolean;
  textColor: string;
}) {
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 14, stiffness: 140 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.filledWrap, animStyle]}>
      <View
        style={[
          styles.bubble,
          { backgroundColor: avatarColor(player._id) },
          isMe && styles.meBubble,
        ]}
      >
        <ThemedText style={styles.initial}>
          {player.displayName[0].toUpperCase()}
        </ThemedText>
      </View>
      <ThemedText numberOfLines={1} style={[styles.playerName, { color: textColor }]}>
        {isMe ? `${player.displayName} (you)` : player.displayName}
      </ThemedText>
    </Animated.View>
  );
}

// ─── EmptySeat ────────────────────────────────────────────────────────────────

function EmptySeat({
  canClaim,
  onClaim,
  borderColor,
  claimColor,
}: {
  canClaim: boolean;
  onClaim: () => void;
  borderColor: string;
  claimColor: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.emptySeat,
        canClaim
          ? { borderColor: claimColor, opacity: pressed ? 0.55 : 1 }
          : { borderColor, opacity: 0.35 },
      ]}
      onPress={canClaim ? onClaim : undefined}
      disabled={!canClaim}
    >
      {canClaim && (
        <ThemedText style={[styles.emptyPlus, { color: claimColor }]}>+</ThemedText>
      )}
    </Pressable>
  );
}

// ─── Seat ─────────────────────────────────────────────────────────────────────
// Handles position animation around the circle.
// Stays mounted when seatCount changes so it can spring to the new position.

function Seat({
  seatIndex,
  seatCount,
  player,
  cx,
  cy,
  radius,
  isMe,
  canClaim,
  onClaim,
  textColor,
  borderColor,
  claimColor,
}: {
  seatIndex: number;
  seatCount: number;
  player: PlayerRecord | null;
  cx: number;
  cy: number;
  radius: number;
  isMe: boolean;
  canClaim: boolean;
  onClaim: () => void;
  textColor: string;
  borderColor: string;
  claimColor: string;
}) {
  const angle = (2 * Math.PI * seatIndex) / seatCount - Math.PI / 2;
  const targetLeft = cx + radius * Math.cos(angle) - WRAP_W / 2;
  const targetTop = cy + radius * Math.sin(angle) - BUBBLE_R;

  const left = useSharedValue(targetLeft);
  const top = useSharedValue(targetTop);

  useEffect(() => {
    left.value = withSpring(targetLeft, { damping: 22, stiffness: 240 });
    top.value = withSpring(targetTop, { damping: 22, stiffness: 240 });
  }, [targetLeft, targetTop]);

  const animStyle = useAnimatedStyle(() => ({
    left: left.value,
    top: top.value,
  }));

  return (
    <Animated.View style={[styles.seatWrap, animStyle]}>
      {player ? (
        <FilledSeat player={player} isMe={isMe} textColor={textColor} />
      ) : (
        <EmptySeat
          canClaim={canClaim}
          onClaim={onClaim}
          borderColor={borderColor}
          claimColor={claimColor}
        />
      )}
    </Animated.View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function LobbyScreen() {
  const { sessionId, userId, code, role } = useLocalSearchParams<{
    sessionId: string;
    userId: string;
    code: string;
    role: string;
  }>();

  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const isStoryteller = role === 'storyteller';

  const [area, setArea] = useState({ w: 0, h: 0 });
  const [codeVisible, setCodeVisible] = useState(true);

  const session = useQuery(api.sessions.getSessionById, {
    sessionId: sessionId as Id<'sessions'>,
  });
  const players = useQuery(api.sessions.listPlayers, {
    sessionId: sessionId as Id<'sessions'>,
  });

  const setSeatCount = useMutation(api.sessions.setSeatCount);
  const claimSeat = useMutation(api.sessions.claimSeat);

  const seatCount = session?.seatCount ?? 4;
  const storyteller = players?.find((p) => p.isStoryteller);
  const circlePlayers = (players ?? []).filter((p) => !p.isStoryteller);
  const myPlayer = players?.find((p) => p._id === userId);
  const isSeated = myPlayer?.seatIndex !== undefined;
  const unseated = circlePlayers.filter((p) => p.seatIndex === undefined);

  const maxOccupied = circlePlayers.reduce(
    (m, p) => Math.max(m, p.seatIndex ?? -1),
    -1,
  );
  const minSeats = Math.max(2, maxOccupied + 1);

  // Circle geometry — derived from the measured container size
  const cx = area.w / 2;
  const cy = area.h / 2;
  const radius = Math.min(area.w * 0.40, area.h * 0.42);

  function toggleCode() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCodeVisible((v) => !v);
  }

  async function handleSetSeats(delta: number) {
    const next = seatCount + delta;
    if (next < minSeats || next > 12) return;
    await setSeatCount({ sessionId: sessionId as Id<'sessions'>, seatCount: next });
  }

  async function handleClaimSeat(seatIndex: number) {
    if (!userId || isSeated) return;
    await claimSeat({
      sessionId: sessionId as Id<'sessions'>,
      userId: userId as Id<'users'>,
      seatIndex,
    });
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>

      {/* ── Header ─────────────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        {isStoryteller ? (
          <>
            {/* Collapsible code + seat stepper */}
            <Pressable style={styles.codeToggleRow} onPress={toggleCode}>
              <ThemedText style={[styles.codeToggleLabel, { color: colors.icon }]}>
                Game Code
              </ThemedText>
              <Ionicons
                name={codeVisible ? 'chevron-up' : 'chevron-down'}
                size={13}
                color={colors.icon}
              />
            </Pressable>

            {codeVisible && (
              <View style={styles.codeBlock}>
                <ThemedText style={styles.codeText}>{code}</ThemedText>
                <View style={styles.stepper}>
                  <Pressable
                    style={[
                      styles.stepBtn,
                      { borderColor: colors.icon },
                      seatCount <= minSeats && styles.stepBtnDisabled,
                    ]}
                    onPress={() => handleSetSeats(-1)}
                    disabled={seatCount <= minSeats}
                  >
                    <ThemedText style={[styles.stepLabel, { color: colors.text }]}>−</ThemedText>
                  </Pressable>
                  <ThemedText style={[styles.stepCount, { color: colors.text }]}>
                    {seatCount} seat{seatCount === 1 ? '' : 's'}
                  </ThemedText>
                  <Pressable
                    style={[
                      styles.stepBtn,
                      { borderColor: colors.icon },
                      seatCount >= 12 && styles.stepBtnDisabled,
                    ]}
                    onPress={() => handleSetSeats(1)}
                    disabled={seatCount >= 12}
                  >
                    <ThemedText style={[styles.stepLabel, { color: colors.text }]}>+</ThemedText>
                  </Pressable>
                </View>
              </View>
            )}

            {storyteller && (
              <ThemedText style={[styles.storytellerLine, { color: colors.icon }]}>
                Storyteller · {storyteller.displayName}
              </ThemedText>
            )}
          </>
        ) : (
          storyteller && (
            <ThemedText style={[styles.storytellerLine, { color: colors.icon }]}>
              Storyteller · {storyteller.displayName}
            </ThemedText>
          )
        )}
      </View>

      {/* ── Circle ─────────────────────────────────────────────────── */}
      <View
        style={styles.circleArea}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setArea({ w: width, h: height });
        }}
      >
        {area.w > 0 &&
          Array.from({ length: seatCount }, (_, i) => {
            const player = circlePlayers.find((p) => p.seatIndex === i) ?? null;
            return (
              <Seat
                key={i}
                seatIndex={i}
                seatCount={seatCount}
                player={player}
                cx={cx}
                cy={cy}
                radius={radius}
                isMe={player?._id === userId}
                canClaim={!isStoryteller && !isSeated && !player}
                onClaim={() => handleClaimSeat(i)}
                textColor={colors.text}
                borderColor={colors.icon}
                claimColor={colors.tint}
              />
            );
          })}
      </View>

      {/* ── Footer ─────────────────────────────────────────────────── */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        {isStoryteller ? (
          <>
            {unseated.length > 0 && (
              <View style={styles.unseatedRow}>
                <ThemedText style={[styles.unseatedLabel, { color: colors.icon }]}>
                  Choosing a seat:
                </ThemedText>
                <View style={styles.badgeRow}>
                  {unseated.map((p) => (
                    <View
                      key={p._id}
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            colorScheme === 'dark' ? '#2a2d30' : '#e8e8e8',
                        },
                      ]}
                    >
                      <ThemedText style={[styles.badgeText, { color: colors.text }]}>
                        {p.displayName}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              </View>
            )}
            <Pressable
              style={[
                styles.startBtn,
                (unseated.length > 0 || circlePlayers.length === 0) &&
                  styles.startBtnDisabled,
              ]}
              disabled={unseated.length > 0 || circlePlayers.length === 0}
            >
              <ThemedText style={styles.startBtnText}>Start Game</ThemedText>
            </Pressable>
          </>
        ) : (
          <ThemedText style={[styles.waitText, { color: colors.icon }]}>
            {!isSeated
              ? 'Tap an empty seat to join the circle'
              : 'Waiting for the storyteller to start…'}
          </ThemedText>
        )}
      </View>

    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  // Header
  header: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    alignItems: 'center',
    gap: 6,
  },
  codeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  codeToggleLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  codeBlock: {
    alignItems: 'center',
    gap: 10,
  },
  codeText: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: 10,
    lineHeight: 54,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    opacity: 0.3,
  },
  stepLabel: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '300',
    textAlign: 'center',
  },
  stepCount: {
    fontSize: 15,
    fontWeight: '600',
    minWidth: 72,
    textAlign: 'center',
  },
  storytellerLine: {
    fontSize: 13,
    fontWeight: '500',
  },

  // Circle area
  circleArea: { flex: 1 },

  // Seat (position wrapper)
  seatWrap: {
    position: 'absolute',
    width: WRAP_W,
    alignItems: 'center',
  },

  // Filled seat
  filledWrap: { alignItems: 'center' },
  bubble: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE_R,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meBubble: {
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  initial: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
  },
  playerName: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: WRAP_W,
  },

  // Empty seat
  emptySeat: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE_R,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPlus: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '300',
  },

  // Footer
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 10,
  },
  unseatedRow: {
    gap: 6,
  },
  unseatedLabel: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  startBtn: {
    height: 52,
    borderRadius: 12,
    backgroundColor: '#0a7ea4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtnDisabled: { opacity: 0.35 },
  startBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  waitText: {
    textAlign: 'center',
    fontSize: 13,
    paddingBottom: 4,
  },
});
