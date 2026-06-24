import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BagTab } from '@/components/bag-tab';
import { ScriptTab } from '@/components/script-tab';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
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
  onPress,
}: {
  player: PlayerRecord;
  isMe: boolean;
  textColor: string;
  onPress?: () => void;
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
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({ alignItems: 'center', opacity: onPress && pressed ? 0.7 : 1 })}
      >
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
      </Pressable>
    </Animated.View>
  );
}

// ─── EmptySeat ────────────────────────────────────────────────────────────────

function EmptySeat({
  canInteract,
  onPress,
  borderColor,
  claimColor,
}: {
  canInteract: boolean;
  onPress: () => void;
  borderColor: string;
  claimColor: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.emptySeat,
        canInteract
          ? { borderColor: claimColor, opacity: pressed ? 0.55 : 1 }
          : { borderColor, opacity: 0.35 },
      ]}
      onPress={canInteract ? onPress : undefined}
      disabled={!canInteract}
    >
      {canInteract && (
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
  canFill,
  onFill,
  onPressPlayer,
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
  canFill: boolean;
  onFill: () => void;
  onPressPlayer?: () => void;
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
        <FilledSeat player={player} isMe={isMe} textColor={textColor} onPress={onPressPlayer} />
      ) : (
        <EmptySeat
          canInteract={canClaim || canFill}
          onPress={canClaim ? onClaim : onFill}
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
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const isStoryteller = role === 'storyteller';

  const [area, setArea] = useState({ w: 0, h: 0 });
  const [codeVisible, setCodeVisible] = useState(true);
  const [activeTab, setActiveTab] = useState<'circle' | 'script' | 'bag'>('circle');
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [fillerSeat, setFillerSeat] = useState<number | null>(null);
  const [fillerName, setFillerName] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRecord | null>(null);
  const [messagingPlayer, setMessagingPlayer] = useState<PlayerRecord | null>(null);
  const [messageText, setMessageText] = useState('');

  const session = useQuery(api.sessions.getSessionById, {
    sessionId: sessionId as Id<'sessions'>,
  });
  const players = useQuery(api.sessions.listPlayers, {
    sessionId: sessionId as Id<'sessions'>,
  });

  const setSeatCount = useMutation(api.sessions.setSeatCount);
  const claimSeat = useMutation(api.sessions.claimSeat);
  const leaveSession = useMutation(api.sessions.leaveSession);
  const addSeatFiller = useMutation(api.sessions.addSeatFiller);
  const kickPlayer = useMutation(api.sessions.kickPlayer);
  const sendMessage = useMutation(api.sessions.sendMessage);
  const dismissMessage = useMutation(api.sessions.dismissMessage);

  const myMessages = useQuery(api.sessions.getMyMessages, {
    userId: userId as Id<'users'>,
  });
  const currentMessage = !isStoryteller ? (myMessages?.[0] ?? null) : null;

  const seatCount = session?.seatCount ?? 4;
  const storyteller = players?.find((p) => p.isStoryteller);
  const circlePlayers = (players ?? []).filter((p) => !p.isStoryteller);
  const myPlayer = players?.find((p) => p._id === userId);
  const isSeated = myPlayer?.seatIndex !== undefined;
  const unseated = circlePlayers.filter((p) => p.seatIndex === undefined);
  const seatedCount = circlePlayers.filter((p) => p.seatIndex !== undefined).length;
  const allSeatsFilled = unseated.length === 0 && seatedCount === seatCount;
  const scriptReady = (session?.script?.length ?? 0) > 0;
  const bagReady = (session?.bag?.length ?? 0) === seatCount;
  const canStart = allSeatsFilled && scriptReady && bagReady;
  const startHint = !allSeatsFilled
    ? `${seatCount - seatedCount} seat${seatCount - seatedCount !== 1 ? 's' : ''} still empty`
    : !scriptReady
    ? 'Set up the Script tab first'
    : !bagReady
    ? 'Fill the Bag tab first'
    : null;

  const maxOccupied = circlePlayers.reduce(
    (m, p) => Math.max(m, p.seatIndex ?? -1),
    -1,
  );
  const minSeats = Math.max(5, maxOccupied + 1);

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
    if (next < minSeats || next > 15) return;
    await setSeatCount({ sessionId: sessionId as Id<'sessions'>, seatCount: next });
  }

  function confirmLeave() {
    setLeaveConfirmVisible(true);
  }

  async function handleLeave() {
    setLeaveConfirmVisible(false);
    await leaveSession({ userId: userId as Id<'users'> });
    router.replace('/');
  }

  async function handleClaimSeat(seatIndex: number) {
    if (!userId || isSeated) return;
    await claimSeat({
      sessionId: sessionId as Id<'sessions'>,
      userId: userId as Id<'users'>,
      seatIndex,
    });
  }

  // Navigate home if kicked
  useEffect(() => {
    if (players !== undefined && !isStoryteller && !players.some((p) => p._id === userId)) {
      router.replace('/');
    }
  }, [players, userId, isStoryteller, router]);

  async function handleKick() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await kickPlayer({ userId: target._id as Id<'users'> });
  }

  function handleOpenMessage() {
    setMessagingPlayer(selectedPlayer);
    setSelectedPlayer(null);
    setMessageText('');
  }

  async function handleSendMessage() {
    if (!messagingPlayer || !messageText.trim()) return;
    await sendMessage({
      sessionId: sessionId as Id<'sessions'>,
      toUserId: messagingPlayer._id as Id<'users'>,
      text: messageText.trim(),
    });
    setMessagingPlayer(null);
    setMessageText('');
  }

  async function handleAddFiller() {
    if (fillerSeat === null || !fillerName.trim()) return;
    await addSeatFiller({
      sessionId: sessionId as Id<'sessions'>,
      displayName: fillerName.trim(),
      seatIndex: fillerSeat,
    });
    setFillerSeat(null);
    setFillerName('');
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>

      {/* ── Leave button ───────────────────────────────────────────── */}
      <Pressable
        style={[styles.leaveBtn, { top: insets.top + 10 }]}
        onPress={confirmLeave}
        hitSlop={12}
      >
        <Ionicons name="chevron-back" size={24} color={colors.icon} />
      </Pressable>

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
                      seatCount >= 15 && styles.stepBtnDisabled,
                    ]}
                    onPress={() => handleSetSeats(1)}
                    disabled={seatCount >= 15}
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

      {/* ── Circle — stays mounted; hidden via display:none when script tab active ── */}
      <View
        style={[styles.circleArea, activeTab !== 'circle' && styles.hidden]}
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
                canFill={isStoryteller && !player}
                onFill={() => { setFillerSeat(i); setFillerName(''); }}
                onPressPlayer={isStoryteller && player ? () => setSelectedPlayer(player) : undefined}
                textColor={colors.text}
                borderColor={colors.icon}
                claimColor={colors.tint}
              />
            );
          })}
      </View>

      {/* ── Script tab content ─────────────────────────────────────── */}
      <View style={[styles.scriptArea, activeTab !== 'script' && styles.hidden]}>
        {session != null && (
          <ScriptTab
            key="st"
            sessionId={sessionId as Id<'sessions'>}
            currentScript={session.script ?? []}
            currentScriptName={session.scriptName}
            currentScriptAuthor={session.scriptAuthor}
            colors={colors}
            colorScheme={colorScheme}
          />
        )}
      </View>

      {/* ── Bag tab content ────────────────────────────────────────── */}
      <View style={[styles.scriptArea, activeTab !== 'bag' && styles.hidden]}>
        {session != null && (
          <BagTab
            key="bag"
            sessionId={sessionId as Id<'sessions'>}
            seatCount={session.seatCount ?? 8}
            script={session.script ?? []}
            currentBag={session.bag ?? []}
            colors={colors}
            colorScheme={colorScheme}
          />
        )}
      </View>

      {/* ── Footer — only shown on circle tab ──────────────────────── */}
      {activeTab === 'circle' && (
        <View style={[styles.footer, { paddingBottom: isStoryteller ? 8 : insets.bottom + 20 }]}>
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
              {startHint && (
                <ThemedText style={[styles.startHint, { color: colors.icon }]}>
                  {startHint}
                </ThemedText>
              )}
              <Pressable
                style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
                disabled={!canStart}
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
      )}

      {/* ── Storyteller tab bar ────────────────────────────────────── */}
      {isStoryteller && (
        <View style={[
          styles.tabBar,
          { paddingBottom: insets.bottom, borderTopColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
        ]}>
          <Pressable style={styles.tabItem} onPress={() => setActiveTab('circle')}>
            <Ionicons
              name="ellipse-outline"
              size={20}
              color={activeTab === 'circle' ? colors.tint : colors.icon}
            />
            <ThemedText style={[styles.tabLabel, { color: activeTab === 'circle' ? colors.tint : colors.icon }]}>
              Circle
            </ThemedText>
          </Pressable>
          <Pressable style={styles.tabItem} onPress={() => setActiveTab('script')}>
            <Ionicons
              name="book-outline"
              size={20}
              color={activeTab === 'script' ? colors.tint : colors.icon}
            />
            <ThemedText style={[styles.tabLabel, { color: activeTab === 'script' ? colors.tint : colors.icon }]}>
              Script
            </ThemedText>
          </Pressable>
          <Pressable style={styles.tabItem} onPress={() => setActiveTab('bag')}>
            <Ionicons
              name="dice-outline"
              size={20}
              color={activeTab === 'bag' ? colors.tint : colors.icon}
            />
            <ThemedText style={[styles.tabLabel, { color: activeTab === 'bag' ? colors.tint : colors.icon }]}>
              Bag
            </ThemedText>
          </Pressable>
        </View>
      )}

      {/* ── Player action sheet (storyteller) ─────────────────────── */}
      <Modal visible={selectedPlayer !== null} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedPlayer(null)}>
          <View style={[styles.actionSheet, { backgroundColor: colors.background }]}>
            <ThemedText style={[styles.actionSheetName, { color: colors.text }]}>
              {selectedPlayer?.displayName}
            </ThemedText>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={handleOpenMessage}
            >
              <Ionicons name="chatbubble-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Message</ThemedText>
            </Pressable>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={handleKick}
            >
              <Ionicons name="person-remove-outline" size={20} color="#EF4444" />
              <ThemedText style={[styles.actionRowText, { color: '#EF4444' }]}>Kick from game</ThemedText>
            </Pressable>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, styles.actionRowCancel, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => setSelectedPlayer(null)}
            >
              <ThemedText style={[styles.actionRowText, { color: colors.icon }]}>Cancel</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* ── Message compose modal (storyteller) ────────────────────── */}
      <Modal visible={messagingPlayer !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>
              Message {messagingPlayer?.displayName}
            </ThemedText>
            <TextInput
              style={[
                styles.messageInput,
                { color: colors.text, borderColor: colors.icon, backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5' },
              ]}
              placeholder="Type a message…"
              placeholderTextColor={colors.icon}
              value={messageText}
              onChangeText={setMessageText}
              multiline
              autoFocus
              textAlignVertical="top"
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setMessagingPlayer(null)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.tint, borderColor: colors.tint }, !messageText.trim() && styles.startBtnDisabled]}
                onPress={handleSendMessage}
                disabled={!messageText.trim()}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Send</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Incoming message modal (player) ────────────────────────── */}
      <Modal visible={currentMessage !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={[styles.messageFrom, { color: colors.icon }]}>
              Message from Storyteller
            </ThemedText>
            <ThemedText style={[styles.messageBody, { color: colors.text }]}>
              {currentMessage?.text}
            </ThemedText>
            <Pressable
              style={[styles.modalBtn, { backgroundColor: colors.tint, borderColor: colors.tint }]}
              onPress={() => currentMessage && dismissMessage({ messageId: currentMessage._id })}
            >
              <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Got it</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ── Seat filler modal ─────────────────────────────────────── */}
      <Modal visible={fillerSeat !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Add Player to Seat {(fillerSeat ?? 0) + 1}</ThemedText>
            <TextInput
              style={[styles.fillerInput, { color: colors.text, borderColor: colors.icon, backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5' }]}
              placeholder="Player name"
              placeholderTextColor={colors.icon}
              value={fillerName}
              onChangeText={setFillerName}
              autoFocus
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={handleAddFiller}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => { setFillerSeat(null); setFillerName(''); }}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.tint, borderColor: colors.tint }, !fillerName.trim() && styles.startBtnDisabled]}
                onPress={handleAddFiller}
                disabled={!fillerName.trim()}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Add</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Leave confirmation modal ───────────────────────────────── */}
      <Modal visible={leaveConfirmVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Leave Game?</ThemedText>
            <ThemedText style={[styles.modalBody, { color: colors.icon }]}>
              {isStoryteller
                ? 'This will end the session for all players.'
                : 'You will be removed from the game.'}
            </ThemedText>
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setLeaveConfirmVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnDestructive]}
                onPress={handleLeave}
              >
                <ThemedText style={styles.modalBtnDestructiveText}>Leave</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  // Leave button
  leaveBtn: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    padding: 4,
  },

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
  fillerInput: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  startHint: {
    fontSize: 12,
    textAlign: 'center',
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

  // Script area (mirrors circleArea but for the script tab)
  scriptArea: { flex: 1 },

  // Hide without unmounting (preserves circle animation state)
  hidden: { display: 'none' },

  // Leave confirmation modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  modalBox: {
    width: '100%',
    borderRadius: 16,
    padding: 24,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  modalBody: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  modalButtons: { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnDestructive: { backgroundColor: '#EF4444', borderColor: '#EF4444' },
  modalBtnDestructiveText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // Player action sheet
  actionSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
    marginTop: 'auto',
  },
  actionSheetName: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  actionDivider: { height: StyleSheet.hairlineWidth },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  actionRowCancel: { justifyContent: 'center' },
  actionRowText: { fontSize: 16, fontWeight: '500' },

  // Message modals
  messageInput: {
    height: 120,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  messageFrom: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  messageBody: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    paddingVertical: 4,
  },

  // Storyteller tab bar
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
