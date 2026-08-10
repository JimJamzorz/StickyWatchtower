import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery } from 'convex/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  Vibration,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BagTab } from '@/components/bag-tab';
import { HistoryTab } from '@/components/history-tab';
import { PlayerScriptTab } from '@/components/player-script-tab';
import { ScriptTab } from '@/components/script-tab';
import { ThemedText } from '@/components/themed-text';
import { TodoTab } from '@/components/todo-tab';
import type { ReminderSuggestion } from '@/constants/character-automations';
import { CHARACTER_AUTOMATIONS } from '@/constants/character-automations';
import { CharacterProvider, useCharacters } from '@/components/character-context';
import { TokenIcon } from '@/components/token-icon';
import { CHARACTERS } from '@/constants/characters';
import type { Character } from '@/constants/characters';
import { mergeCharacters } from '@/constants/custom-characters';
import { Colors } from '@/constants/theme';
import TOKEN_IMAGES from '@/constants/token-images';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useDeviceId } from '@/hooks/use-device-id';

if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

// ─── Layout constants ─────────────────────────────────────────────────────────

const BUBBLE = 64;
const BUBBLE_R = BUBBLE / 2;
const WRAP_W = 88;

const REM = 34;       // reminder token diameter
const REM_R = REM / 2;
const REM_GAP = 5;    // gap between tokens

const POINT_BUBBLE = 48;
const POINT_BUBBLE_R = POINT_BUBBLE / 2;
const POINT_WRAP = 68;
const POINT_CIRCLE_SIZE = 320;

const PALETTE = [
  '#c52b2b', '#10B981', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#0EA5E9',
];

const TEAM_COLOR: Record<string, string> = {
  townsfolk: '#0a7ea4',
  outsider: '#6366F1',
  minion: '#F97316',
  demon: '#EF4444',
  traveller: '#10B981',
  fabled: '#F59E0B',
  loric: '#14B8A6',
};

// Synthetic reminder tokens not tied to a real character (see reminder picker's General section).
const GENERAL_REMINDER_COLOR: Record<string, string> = {
  'general-good': TEAM_COLOR.townsfolk,
  'general-evil': TEAM_COLOR.demon,
};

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
  character?: string;
  isDead?: boolean;
  isRevealed?: boolean;
  markedForDeath?: boolean;
  ghostVoteUsed?: boolean;
  isSeatFiller?: boolean;
};

// ─── FilledSeat ───────────────────────────────────────────────────────────────
// Pops in with a spring scale when first mounted.

function FilledSeat({
  player,
  isMe,
  textColor,
  onPress,
  showCharacter,
  showFlags,
  playerNotes,
  guessCharacter,
}: {
  player: PlayerRecord;
  isMe: boolean;
  textColor: string;
  onPress?: () => void;
  showCharacter?: boolean;
  showFlags?: boolean;
  playerNotes?: string[];
  guessCharacter?: string | null;
}) {
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 14, stiffness: 140 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const { characterMap } = useCharacters();
  const effectiveCharacter = showCharacter ? player.character : guessCharacter ?? null;
  const isGuess = !showCharacter && !!guessCharacter;
  const charName = effectiveCharacter
    ? (characterMap.get(effectiveCharacter)?.name ?? null)
    : null;

  return (
    <Animated.View style={[styles.filledWrap, animStyle]}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({ alignItems: 'center', opacity: onPress && pressed ? 0.7 : 1 })}
      >
        <View style={styles.bubbleWrap}>
          {effectiveCharacter ? (
            <TokenIcon characterId={effectiveCharacter} size={BUBBLE} />
          ) : (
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
          )}
          <View style={styles.playerNameOverlay}>
            <ThemedText numberOfLines={1} style={[styles.playerNameOverlayText, player.isDead && styles.deadName]}>
              {isMe ? `${player.displayName} (you)` : player.displayName}
            </ThemedText>
          </View>
          {player.isDead && (
            <View style={styles.deadOverlay}>
              <Ionicons name="skull" size={28} color="#fff" />
            </View>
          )}
          {charName && (
            <View style={styles.charNameOverlay}>
              <ThemedText numberOfLines={1} style={styles.charNameOverlayText}>
                {charName}
              </ThemedText>
            </View>
          )}
          {showFlags && player.markedForDeath && (
            <View style={styles.markedForDeathBadge}>
              <Ionicons name="close" size={12} color="#fff" />
            </View>
          )}
          {isGuess && (
            <View style={styles.guessBadge}>
              <Text style={styles.guessBadgeText}>?</Text>
            </View>
          )}
        </View>
        {showFlags && player.isDead && !player.ghostVoteUsed && (
          <ThemedText style={styles.ghostVoteAvailableLabel}>ghost vote</ThemedText>
        )}
        {playerNotes && playerNotes.map((note, i) => (
          <ThemedText key={i} numberOfLines={1} style={[styles.seatNote, { color: textColor }]}>
            · {note}
          </ThemedText>
        ))}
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
  showCharacter,
  showFlags,
  playerNotes,
  guessCharacter,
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
  showCharacter?: boolean;
  showFlags?: boolean;
  playerNotes?: string[];
  guessCharacter?: string | null;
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
        <FilledSeat player={player} isMe={isMe} textColor={textColor} onPress={onPressPlayer} showCharacter={showCharacter} showFlags={showFlags} playerNotes={playerNotes} guessCharacter={guessCharacter} />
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

// ─── PointCircle ──────────────────────────────────────────────────────────────
// Static (view-only) or interactive (tap to toggle highlighted seats).

function PointCircle({
  players,
  seatCount,
  highlighted,
  onToggle,
  colors,
  showCharacters = false,
  selfSeat,
}: {
  players: PlayerRecord[];
  seatCount: number;
  highlighted: Set<number>;
  onToggle?: (i: number) => void;
  colors: typeof Colors.light;
  showCharacters?: boolean;
  selfSeat?: number;
}) {
  const { width: winWidth } = useWindowDimensions();
  // Grow the circle on larger screens (iPads) so seats have more breathing room.
  const size = Math.min(Math.max(winWidth * 0.62, POINT_CIRCLE_SIZE), 560);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.36;

  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      {Array.from({ length: seatCount }, (_, i) => {
        const angle = (2 * Math.PI * i) / seatCount - Math.PI / 2;
        const left = cx + radius * Math.cos(angle) - POINT_WRAP / 2;
        const top = cy + radius * Math.sin(angle) - POINT_BUBBLE_R;
        const player = players.find((p) => p.seatIndex === i);
        const isHL = highlighted.has(i);
        const isSelf = i === selfSeat;
        return (
          <Pressable
            key={i}
            style={[styles.pointSeatWrap, { left, top }]}
            onPress={() => onToggle?.(i)}
            disabled={!onToggle}
          >
            <View
              style={[
                styles.pointBubble,
                { backgroundColor: player ? avatarColor(player._id) : colors.icon + '22' },
                isHL && styles.pointBubbleHL,
                isSelf && styles.pointBubbleSelf,
              ]}
            >
              {showCharacters && player?.character ? (
                <TokenIcon characterId={player.character} size={POINT_BUBBLE} />
              ) : player ? (
                <ThemedText style={styles.pointInitial}>
                  {player.displayName[0].toUpperCase()}
                </ThemedText>
              ) : null}
            </View>
            <ThemedText
              numberOfLines={1}
              style={[styles.pointName, { color: isHL ? '#F97316' : isSelf ? '#3B82F6' : colors.text }]}
            >
              {player?.displayName ?? ''}{isSelf ? ' (You)' : ''}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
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
  const [activeTab, setActiveTab] = useState<'circle' | 'script' | 'bag' | 'history' | 'todo'>('circle');
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);
  const [dismissedReceipts, setDismissedReceipts] = useState<Set<string>>(new Set());
  const [fillerSeat, setFillerSeat] = useState<number | null>(null);
  const [fillerName, setFillerName] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRecord | null>(null);
  const [messagingPlayer, setMessagingPlayer] = useState<PlayerRecord | null>(null);
  const [messageText, setMessageText] = useState('');
  const [messageIncludePoint, setMessageIncludePoint] = useState(false);
  const [messagePointSeats, setMessagePointSeats] = useState<Set<number>>(new Set());
  const [messageCharacterIds, setMessageCharacterIds] = useState<string[]>([]);
  const [charPickerVisible, setCharPickerVisible] = useState(false);
  const [charPickerTemp, setCharPickerTemp] = useState<Set<string>>(new Set());
  const [bluffPickerVisible, setBluffPickerVisible] = useState(false);
  const [bluffPickerTemp, setBluffPickerTemp] = useState<Set<string>>(new Set());
  const [fabledPickerVisible, setFabledPickerVisible] = useState(false);
  const [fabledPickerFilter, setFabledPickerFilter] = useState<'fabled' | 'loric'>('fabled');
  const [fabledPickerTemp, setFabledPickerTemp] = useState<Set<string>>(new Set());
  const [preAssignPickerVisible, setPreAssignPickerVisible] = useState(false);
  const [midGameCharPickerVisible, setMidGameCharPickerVisible] = useState(false);
  const [locallyDismissedMessageId, setLocallyDismissedMessageId] = useState<string | null>(null);
  const [fillerShow, setFillerShow] = useState<{
    playerName: string;
    text: string;
    characterIds?: string[];
    seatNumbers?: number[];
    recipientSeat?: number;
  } | null>(null);
  const [playerPointVisible, setPlayerPointVisible] = useState(false);
  const [playerPointSeats, setPlayerPointSeats] = useState<Set<number>>(new Set());
  const [playerPointText, setPlayerPointText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyTextVisible, setReplyTextVisible] = useState(false);
  const [notesTarget, setNotesTarget] = useState<PlayerRecord | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [notes, setNotes] = useState<Record<string, string[]>>({});
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [playerMenuTarget, setPlayerMenuTarget] = useState<PlayerRecord | null>(null);
  const [guessPickerTarget, setGuessPickerTarget] = useState<PlayerRecord | null>(null);
  const [reminderAutomation, setReminderAutomation] = useState<{
    recipientName: string;
    items: Array<{ suggestion: ReminderSuggestion; targetPlayer: PlayerRecord | null; targetCharName: string }>;
    checked: Set<number>;
  } | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [seatsModalVisible, setSeatsModalVisible] = useState(false);
  const [characterInfoTarget, setCharacterInfoTarget] = useState<PlayerRecord | null>(null);
  const [reminderPickerTarget, setReminderPickerTarget] = useState<PlayerRecord | null>(null);

  const deviceId = useDeviceId();
  const callerArgs =
    deviceId === undefined
      ? null
      : {
          userId: userId as Id<'users'>,
          deviceId: deviceId ?? undefined,
        };

  const session = useQuery(
    api.sessions.getSessionById,
    callerArgs ? { sessionId: sessionId as Id<'sessions'>, ...callerArgs } : 'skip',
  );
  const players = useQuery(
    api.sessions.listPlayers,
    callerArgs ? { sessionId: sessionId as Id<'sessions'>, ...callerArgs } : 'skip',
  );

  const setSeatCount = useMutation(api.sessions.setSeatCount);
  const claimSeat = useMutation(api.sessions.claimSeat);
  const leaveSeat = useMutation(api.sessions.leaveSeat);
  const leaveSession = useMutation(api.sessions.leaveSession);
  const addSeatFiller = useMutation(api.sessions.addSeatFiller);
  const startGame = useMutation(api.sessions.startGame);
  const switchToDay = useMutation(api.sessions.switchToDay);
  const advanceToNight = useMutation(api.sessions.advanceToNight);
  const sendTokenReveal = useMutation(api.sessions.sendTokenReveal);
  const sendPointMessage = useMutation(api.sessions.sendPointMessage);
  const kickPlayer = useMutation(api.sessions.kickPlayer);
  const setPlayerDead = useMutation(api.sessions.setPlayerDead);
  const revealPlayer = useMutation(api.sessions.revealPlayer);
  const revealAll = useMutation(api.sessions.revealAll);
  const sendMessage = useMutation(api.sessions.sendMessage);
  const acknowledgeMessage = useMutation(api.sessions.acknowledgeMessage);
  const setBluffs = useMutation(api.sessions.setBluffs);
  const setFabled = useMutation(api.sessions.setFabled);
  const setPlayerCharacter = useMutation(api.sessions.setPlayerCharacter);
  const resetGame = useMutation(api.sessions.resetGame);
  const setNominationsOpen = useMutation(api.sessions.setNominationsOpen);
  const addPlayerReminder = useMutation(api.sessions.addPlayerReminder);
  const removePlayerReminder = useMutation(api.sessions.removePlayerReminder);
  const setMarkedForDeath = useMutation(api.sessions.setMarkedForDeath);
  const setGhostVoteUsed = useMutation(api.sessions.setGhostVoteUsed);


  const myMessages = useQuery(
    api.sessions.getMyMessages,
    callerArgs ?? 'skip',
  );
  const sessionMessages = useQuery(
    api.sessions.getSessionMessages,
    callerArgs && isStoryteller
      ? { sessionId: sessionId as Id<'sessions'>, ...callerArgs }
      : 'skip',
  );
  const acknowledgedMessages = sessionMessages?.filter((m) => m.acknowledged) ?? [];
  const rawCurrentMessage = myMessages?.[0] ?? null;
  const currentMessage = rawCurrentMessage?._id === locallyDismissedMessageId ? null : rawCurrentMessage;

  // Vibrate when a new message arrives
  useEffect(() => {
    if (currentMessage && Platform.OS !== 'web') {
      Vibration.vibrate(1000);
    }
  }, [currentMessage?._id]);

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

  const isGameActive = session?.status === 'active';

  const maxOccupied = circlePlayers.reduce(
    (m, p) => Math.max(m, p.seatIndex ?? -1),
    -1,
  );
  const minSeats = Math.max(5, maxOccupied + 1);

  // Builtin characters plus this session's custom characters
  const { characterMap: charMap } = useMemo(
    () => mergeCharacters(session?.customCharacters),
    [session?.customCharacters],
  );

  // Bluff / fabled derived data
  const bluffPool = (session?.script ?? []).filter(id => {
    const char = charMap.get(id);
    return char && (char.team === 'townsfolk' || char.team === 'outsider') && !(session?.bag ?? []).includes(id);
  });
  const fabledPool = CHARACTERS.filter(c => c.team === 'fabled' || c.team === 'loric');
  const activeBluffs = session?.bluffs ?? [];
  const activeFabled = session?.fabled ?? [];

  // Circle geometry — derived from the measured container size
  const cx = area.w / 2;
  const cy = area.h / 2;
  const radius = Math.min(area.w * 0.40, area.h * 0.42);

  const nominationsOpen = session?.nominationsOpen ?? false;
  const livingCount = circlePlayers.filter((p) => p.seatIndex !== undefined && !p.isDead).length;
  const voteThreshold = Math.floor(livingCount / 2) + 1;

  async function handleStartGame() {
    const scriptFabled = (session?.script ?? []).filter((id) => {
      const char = charMap.get(id);
      return char && (char.team === 'fabled' || char.team === 'loric');
    });
    if (scriptFabled.length > 0) {
      const merged = new Set([...activeFabled, ...scriptFabled]);
      if (merged.size !== activeFabled.length) {
        await setFabled({ sessionId: sessionId as Id<'sessions'>, fabled: Array.from(merged) });
      }
    }
    await startGame({ sessionId: sessionId as Id<'sessions'> });
  }

  async function handleSwitchToDay() {
    await switchToDay({ sessionId: sessionId as Id<'sessions'> });
  }

  async function handleAdvanceToNight() {
    await advanceToNight({ sessionId: sessionId as Id<'sessions'> });
  }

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
    try {
      await claimSeat({
        sessionId: sessionId as Id<'sessions'>,
        userId: userId as Id<'users'>,
        seatIndex,
      });
    } catch {
      Alert.alert('Seat taken', 'That seat was just taken by someone else — pick another.');
    }
  }

  async function handleLeaveSeat() {
    if (!userId) return;
    await leaveSeat({ userId: userId as Id<'users'> });
  }

  // Navigate home if kicked
  useEffect(() => {
    if (players !== undefined && !isStoryteller && !players.some((p) => p._id === userId)) {
      router.replace('/');
    }
  }, [players, userId, isStoryteller, router]);

  // When game starts, move storyteller off the Bag tab
  useEffect(() => {
    if (isGameActive && activeTab === 'bag') setActiveTab('circle');
  }, [isGameActive]);

  // Load per-session notes from local storage
  const notesKey = `player_notes_${sessionId}`;
  useEffect(() => {
    AsyncStorage.getItem(notesKey).then((json) => {
      if (json) { try { setNotes(JSON.parse(json)); } catch {} }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notesKey]);

  function saveNotes(next: Record<string, string[]>) {
    setNotes(next);
    AsyncStorage.setItem(notesKey, JSON.stringify(next));
  }

  // Load per-session character guesses from local storage
  const guessesKey = `player_guesses_${sessionId}`;
  useEffect(() => {
    AsyncStorage.getItem(guessesKey).then((json) => {
      if (json) { try { setGuesses(JSON.parse(json)); } catch {} }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guessesKey]);

  function saveGuess(playerId: string, characterId: string | null) {
    setGuesses((prev) => {
      const next = { ...prev };
      if (characterId === null) { delete next[playerId]; } else { next[playerId] = characterId; }
      AsyncStorage.setItem(guessesKey, JSON.stringify(next));
      return next;
    });
  }

  function addNote(playerId: string) {
    if (!noteInput.trim()) return;
    const current = notes[playerId] ?? [];
    saveNotes({ ...notes, [playerId]: [...current, noteInput.trim()] });
    setNoteInput('');
  }

  function deleteNote(playerId: string, index: number) {
    const current = notes[playerId] ?? [];
    saveNotes({ ...notes, [playerId]: current.filter((_, i) => i !== index) });
  }

  async function handleToggleDead() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await setPlayerDead({ userId: target._id as Id<'users'>, isDead: !target.isDead });
  }

  async function handleToggleMarkedForDeath() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await setMarkedForDeath({ userId: target._id as Id<'users'>, markedForDeath: !target.markedForDeath });
  }

  async function handleToggleGhostVoteUsed() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await setGhostVoteUsed({ userId: target._id as Id<'users'>, ghostVoteUsed: !target.ghostVoteUsed });
  }

  function handleOpenPoint() {
    setMessagingPlayer(selectedPlayer);
    setSelectedPlayer(null);
    setMessageText('');
    setMessageIncludePoint(true);
    setMessagePointSeats(new Set());
    setMessageCharacterIds([]);
  }

  function dismissCurrentMessage() {
    if (currentMessage) {
      setLocallyDismissedMessageId(currentMessage._id);
      acknowledgeMessage({ messageId: currentMessage._id });
    }
  }

  async function handleSendPlayerPoint() {
    const st = players?.find((p) => p.isStoryteller);
    if (!st || playerPointSeats.size === 0) return;
    const text = playerPointText.trim();
    const replyTo = currentMessage;
    setPlayerPointVisible(false);
    setPlayerPointText('');
    await sendPointMessage({
      sessionId: sessionId as Id<'sessions'>,
      toUserId: st._id as Id<'users'>,
      fromUserId: userId as Id<'users'>,
      seatNumbers: Array.from(playerPointSeats),
      text,
    });
    setPlayerPointSeats(new Set());
    if (replyTo) await acknowledgeMessage({ messageId: replyTo._id });
  }

  async function handleSendReply() {
    if (!replyText.trim() || !currentMessage) return;
    const msg = currentMessage;
    const text = replyText.trim();
    const recipientId = msg.fromUserId
      ? msg.fromUserId as Id<'users'>
      : players?.find((p) => p.isStoryteller)?._id as Id<'users'> | undefined;
    if (!recipientId) return;
    setReplyText('');
    setReplyTextVisible(false);
    await sendMessage({
      sessionId: sessionId as Id<'sessions'>,
      toUserId: recipientId,
      text,
      fromUserId: userId as Id<'users'>,
    });
    await acknowledgeMessage({ messageId: msg._id });
  }

  async function handleSendToken(playerId: string, characterId: string) {
    await sendTokenReveal({
      sessionId: sessionId as Id<'sessions'>,
      toUserId: playerId as Id<'users'>,
      characterId,
    });
    const recipient = players?.find((p) => p._id === playerId);
    if (recipient && !recipient.deviceId && !recipient.isStoryteller) {
      setFillerShow({ playerName: recipient.displayName, text: '', characterIds: [characterId] });
    }
  }

  async function handleShowToken() {
    const character = selectedPlayer?.character;
    if (!character) return;
    const target = selectedPlayer!;
    setSelectedPlayer(null);
    await sendTokenReveal({
      sessionId: sessionId as Id<'sessions'>,
      toUserId: target._id as Id<'users'>,
      characterId: character,
    });
    const targetFull = players?.find((p) => p._id === target._id);
    if (targetFull && !targetFull.deviceId && !targetFull.isStoryteller) {
      setFillerShow({ playerName: target.displayName, text: '', characterIds: [character] });
    }
  }

  async function handleKick() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await kickPlayer({ userId: target._id as Id<'users'> });
  }

  async function handleRevealPlayer() {
    if (!selectedPlayer) return;
    const target = selectedPlayer;
    setSelectedPlayer(null);
    await revealPlayer({ userId: target._id as Id<'users'> });
  }

  async function handleRevealAll() {
    setMenuVisible(false);
    await revealAll({ sessionId: sessionId as Id<'sessions'> });
  }

  function handleOpenMessage() {
    setMessagingPlayer(selectedPlayer);
    setSelectedPlayer(null);
    setMessageText('');
    setMessageIncludePoint(false);
    setMessagePointSeats(new Set());
    setMessageCharacterIds([]);
  }

  async function handleSendMessage() {
    if (!messagingPlayer) return;
    const toUserId = messagingPlayer._id as Id<'users'>;
    const text = messageText.trim();
    const charIds = messageCharacterIds.length > 0 ? messageCharacterIds : undefined;

    if (messageIncludePoint) {
      await sendPointMessage({
        sessionId: sessionId as Id<'sessions'>,
        toUserId,
        seatNumbers: Array.from(messagePointSeats),
        text,
        characterIds: charIds,
      });
    } else {
      await sendMessage({
        sessionId: sessionId as Id<'sessions'>,
        toUserId,
        text,
        characterIds: charIds,
        fromUserId: isStoryteller ? undefined : userId as Id<'users'>,
      });
    }

    const recipientFull = players?.find((p) => p._id === messagingPlayer._id);
    const isFiller = !!(recipientFull && !recipientFull.deviceId && !recipientFull.isStoryteller);

    setMessagingPlayer(null);
    setMessageText('');
    setMessageIncludePoint(false);
    setMessagePointSeats(new Set());
    setMessageCharacterIds([]);

    if (isFiller) {
      setFillerShow({
        playerName: messagingPlayer.displayName,
        text,
        characterIds: charIds,
        seatNumbers: messageIncludePoint ? Array.from(messagePointSeats) : undefined,
        recipientSeat: recipientFull?.seatIndex,
      });
    }

    if (isStoryteller && charIds && recipientFull?.character) {
      showAutomationIfApplicable(messagingPlayer.displayName, recipientFull.character, charIds);
    }
  }

  function showAutomationIfApplicable(recipientName: string, recipientCharacter: string, charIds: string[]) {
    const automation = CHARACTER_AUTOMATIONS[recipientCharacter];
    if (!automation || charIds.length < automation.minSentCharacters) return;
    const suggestions = automation.getSuggestions(charIds);
    const items = suggestions.map((suggestion) => {
      const targetCharId = charIds[suggestion.targetCharacterIndex];
      const targetPlayer = (players ?? []).find(
        (p) => !p.isStoryteller && p.character === targetCharId,
      ) ?? null;
      const targetCharName = charMap.get(targetCharId)?.name ?? targetCharId;
      return { suggestion, targetPlayer, targetCharName };
    });
    const checked = new Set(items.map((_, i) => i).filter((i) => items[i].targetPlayer !== null));
    setReminderAutomation({ recipientName, items, checked });
  }

  function renderReminderGroup(charId: string, char: Character, tokens: string[]) {
    const color = TEAM_COLOR[char.team] ?? colors.tint;
    return (
      <View key={charId} style={styles.remPickerGroup}>
        <View style={styles.remPickerGroupHeader}>
          <View style={[styles.remPickerDot, { backgroundColor: color }]} />
          <ThemedText style={[styles.remPickerCharName, { color }]}>
            {char.name}
          </ThemedText>
        </View>
        {tokens.map((text, i) => (
          <Pressable
            key={`${text}-${i}`}
            style={({ pressed }) => [
              styles.remPickerRow,
              { borderColor: colorScheme === 'dark' ? '#2a2d30' : '#e8e8e8', opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => {
              if (!reminderPickerTarget) return;
              addPlayerReminder({
                sessionId: sessionId as Id<'sessions'>,
                targetUserId: reminderPickerTarget._id,
                text,
                characterId: charId,
              });
              setReminderPickerTarget(null);
            }}
          >
            <View style={[styles.remPickerSwatch, { backgroundColor: color + '30', borderColor: color }]}>
              <ThemedText style={[styles.remPickerSwatchText, { color }]}>
                {text.slice(0, 3).toUpperCase()}
              </ThemedText>
            </View>
            <ThemedText style={[styles.remPickerText, { color: colors.text }]}>
              {text}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    );
  }

  function handleReplayMessage(msg: {
    toUserId: string;
    text: string;
    type?: 'text' | 'token' | 'point';
    characterId?: string;
    characterIds?: string[];
    seatNumbers?: number[];
    playerName: string;
  }) {
    const recipient = players?.find((p) => p._id === msg.toUserId);
    setFillerShow({
      playerName: msg.playerName,
      text: msg.text,
      characterIds: msg.type === 'token'
        ? (msg.characterId ? [msg.characterId] : undefined)
        : msg.characterIds,
      seatNumbers: msg.type === 'point' ? msg.seatNumbers : undefined,
      recipientSeat: recipient?.seatIndex,
    });
  }

  async function handleAddFiller() {
    if (fillerSeat === null || !fillerName.trim()) return;
    try {
      await addSeatFiller({
        sessionId: sessionId as Id<'sessions'>,
        displayName: fillerName.trim(),
        seatIndex: fillerSeat,
      });
    } catch {
      Alert.alert('Seat taken', 'That seat was just taken by someone else — pick another.');
      setFillerSeat(null);
      setFillerName('');
      return;
    }
    setFillerSeat(null);
    setFillerName('');
  }

  return (
    <CharacterProvider custom={session?.customCharacters}>
    <View style={[styles.root, { backgroundColor: colors.background }]}>

      {/* ── Leave button ───────────────────────────────────────────── */}
      <Pressable
        style={[styles.leaveBtn, { top: insets.top + 10 }]}
        onPress={confirmLeave}
        hitSlop={12}
      >
        <Ionicons name="chevron-back" size={24} color={colors.icon} />
      </Pressable>

      {/* ── Menu button (storyteller only) ─────────────────────────── */}
      {isStoryteller && (
        <Pressable
          style={[styles.menuBtn, { top: insets.top + 10 }]}
          onPress={() => setMenuVisible(true)}
          hitSlop={12}
        >
          <Ionicons name="ellipsis-vertical" size={22} color={colors.icon} />
        </Pressable>
      )}

      {/* ── Header ─────────────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        {isStoryteller ? (
          <>
            {/* Collapsible code + seat stepper — lobby only; hidden once game starts */}
            {!isGameActive && (
              <>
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
              </>
            )}

            {storyteller && (
              <ThemedText style={[styles.storytellerLine, { color: colors.icon }]}>
                Storyteller · {storyteller.displayName}
              </ThemedText>
            )}
            {isGameActive && session?.phase && (
              <View style={[
                styles.phasePill,
                { backgroundColor: session.phase === 'night' ? '#1e293b' : '#FEF3C7' },
              ]}>
                <ThemedText style={[styles.phasePillText, { color: session.phase === 'night' ? '#93C5FD' : '#92400E' }]}>
                  {session.phase === 'night' ? '🌙' : '☀️'} {session.phase === 'night' ? 'Night' : 'Day'} {session.round ?? 1}
                </ThemedText>
              </View>
            )}
          </>
        ) : (
          <>
            {storyteller && (
              <Pressable
                onPress={() => {
                  setMessagingPlayer(storyteller as PlayerRecord);
                  setMessageText('');
                  setMessageIncludePoint(false);
                  setMessagePointSeats(new Set());
                  setMessageCharacterIds([]);
                }}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                hitSlop={8}
              >
                <ThemedText style={[styles.storytellerLine, { color: colors.tint }]}>
                  Storyteller · {storyteller.displayName}
                </ThemedText>
              </Pressable>
            )}
            {isGameActive && session?.phase && (
              <View style={[
                styles.phasePill,
                { backgroundColor: session.phase === 'night' ? '#1e293b' : '#FEF3C7' },
              ]}>
                <ThemedText style={[styles.phasePillText, { color: session.phase === 'night' ? '#93C5FD' : '#92400E' }]}>
                  {session.phase === 'night' ? '🌙' : '☀️'} {session.phase === 'night' ? 'Night' : 'Day'} {session.round ?? 1}
                </ThemedText>
              </View>
            )}
          </>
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
                onPressPlayer={player ? (isStoryteller ? () => setSelectedPlayer(player) : () => setPlayerMenuTarget(player)) : undefined}
                showCharacter={(isStoryteller) || !!(isGameActive && player?.isRevealed)}
                showFlags={isStoryteller}
                playerNotes={player ? (notes[player._id] ?? []) : undefined}
                guessCharacter={(!isStoryteller && player && !player.isRevealed) ? (guesses[player._id] ?? null) : null}
                textColor={colors.text}
                borderColor={colors.icon}
                claimColor={colors.tint}
              />
            );
          })}

        {/* ── Reminder tokens (storyteller only) ────────────────── */}
        {isStoryteller && area.w > 0 && circlePlayers
          .filter((p) => p.seatIndex !== undefined)
          .flatMap((player) => {
            const seatIdx = player.seatIndex!;
            const angle = (2 * Math.PI * seatIdx) / seatCount - Math.PI / 2;
            const playerRems = (session?.playerReminders ?? []).filter(
              (r) => r.targetUserId === player._id,
            );
            // slots: existing reminders then one "+" add button
            return [...playerRems, null].map((rem, slotIdx) => {
              const r = radius - BUBBLE_R - REM_GAP - REM_R - slotIdx * (REM + REM_GAP);
              if (r < REM_R + 6) return null;
              const x = cx + r * Math.cos(angle);
              const y = cy + r * Math.sin(angle);
              if (rem === null) {
                return (
                  <Pressable
                    key={`${player._id}-plus`}
                    style={[styles.remPlus, { left: x - REM_R, top: y - REM_R, borderColor: colors.tint }]}
                    onPress={() => setReminderPickerTarget(player)}
                    hitSlop={6}
                  >
                    <ThemedText style={[styles.remPlusText, { color: colors.tint }]}>+</ThemedText>
                  </Pressable>
                );
              }
              const char = charMap.get(rem.characterId);
              const color = GENERAL_REMINDER_COLOR[rem.characterId] ?? TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
              const remTokenImage = TOKEN_IMAGES[rem.characterId];
              return (
                <Pressable
                  key={`${player._id}-${slotIdx}-${rem.text}`}
                  style={[styles.remToken, { left: x - REM_R, top: y - REM_R, backgroundColor: color + '30', borderColor: color }]}
                  onPress={() => removePlayerReminder({ sessionId: sessionId as Id<'sessions'>, targetUserId: player._id, text: rem.text, characterId: rem.characterId })}
                  hitSlop={4}
                >
                  {remTokenImage ? (
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    <Image source={remTokenImage as any} style={styles.remTokenImg} />
                  ) : null}
                  <ThemedText style={[styles.remTokenText, { color }]} numberOfLines={1}>
                    {rem.text.slice(0, 4)}
                  </ThemedText>
                </Pressable>
              );
            });
          })}

        {/* ── Nominations display — center of circle ────────────── */}
        {isGameActive && area.w > 0 && (nominationsOpen || (isStoryteller && session?.phase === 'day')) && (
          <Pressable
            style={[
              styles.nominationsCenter,
              nominationsOpen
                ? { backgroundColor: '#EF444422', borderColor: '#EF4444' }
                : { backgroundColor: 'transparent', borderColor: colors.icon + '44' },
              { left: cx - 60, top: cy - 36 },
            ]}
            onPress={isStoryteller ? () => setNominationsOpen({ sessionId: sessionId as Id<'sessions'>, open: !nominationsOpen }) : undefined}
            disabled={!isStoryteller}
          >
            {nominationsOpen ? (
              <>
                <ThemedText style={styles.nominationsLabel}>VOTES NEEDED</ThemedText>
                <ThemedText style={styles.nominationsCount}>{voteThreshold}</ThemedText>
              </>
            ) : (
              <ThemedText style={[styles.nominationsLabel, { color: colors.icon }]}>
                Nominations
              </ThemedText>
            )}
          </Pressable>
        )}

        {/* ── Bottom-left panel: bluffs (ST only) + fabled/loric ── */}
        {isGameActive && (
          <View style={styles.bottomLeftPanel}>
            {isStoryteller && (
              <Pressable
                onPress={() => { setBluffPickerTemp(new Set(activeBluffs)); setBluffPickerVisible(true); }}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <ThemedText style={[styles.panelLabel, { color: colors.icon }]}>
                  Bluffs {activeBluffs.length > 0 ? `(${activeBluffs.length})` : '·tap to set'}
                </ThemedText>
                {activeBluffs.length > 0 && (
                  <View style={styles.panelTokenRow}>
                    {activeBluffs.map((id) => (
                      <Pressable
                        key={id}
                        onPress={() => setCharacterInfoTarget({ _id: id, displayName: '', isStoryteller: false, character: id })}
                      >
                        <TokenIcon characterId={id} size={36} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </Pressable>
            )}
            {activeFabled.length > 0 && (
              <View>
                <ThemedText style={[styles.panelLabel, { color: colors.icon }]}>Fabled</ThemedText>
                <View style={styles.panelTokenRow}>
                  {activeFabled.map((id) => (
                    <Pressable
                      key={id}
                      onPress={() => setCharacterInfoTarget({ _id: id, displayName: '', isStoryteller: false, character: id })}
                      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                    >
                      <TokenIcon characterId={id} size={36} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}
      </View>

      {/* ── Script tab content ─────────────────────────────────────── */}
      <View style={[styles.scriptArea, activeTab !== 'script' && styles.hidden]}>
        {session != null && (
          isStoryteller && !isGameActive ? (
            <ScriptTab
              key="st"
              sessionId={sessionId as Id<'sessions'>}
              currentScript={session.script ?? []}
              currentScriptName={session.scriptName}
              currentScriptAuthor={session.scriptAuthor}
              currentCustomCharacters={session.customCharacters}
              colors={colors}
              colorScheme={colorScheme}
            />
          ) : (
            <PlayerScriptTab
              key="pst"
              script={session.script ?? []}
              scriptName={session.scriptName}
              colors={colors}
              colorScheme={colorScheme}
            />
          )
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
            currentBluffs={session.bluffs ?? []}
            colors={colors}
            colorScheme={colorScheme}
          />
        )}
      </View>

      {/* ── History tab content ────────────────────────────────────── */}
      <View style={[styles.scriptArea, activeTab !== 'history' && styles.hidden]}>
        <HistoryTab
          messages={sessionMessages ?? []}
          colors={colors}
          colorScheme={colorScheme}
          onReplay={handleReplayMessage}
        />
      </View>

      {/* ── Todo tab content ───────────────────────────────────────── */}
      <View style={[styles.scriptArea, activeTab !== 'todo' && styles.hidden]}>
        <TodoTab
          key={session?.round ?? 0}
          isGameActive={isGameActive}
          players={players ?? []}
          sentMessages={sessionMessages ?? []}
          bluffs={session?.bluffs ?? []}
          onSendToken={handleSendToken}
          onSendCharacters={async (playerId, characterIds) => {
            await sendMessage({
              sessionId: sessionId as Id<'sessions'>,
              toUserId: playerId as Id<'users'>,
              text: '',
              characterIds,
            });
            const recipient = players?.find((p) => p._id === playerId);
            if (recipient && !recipient.deviceId && !recipient.isStoryteller) {
              setFillerShow({ playerName: recipient.displayName, text: '', characterIds });
            }
            if (recipient?.character) {
              showAutomationIfApplicable(recipient.displayName, recipient.character, characterIds);
            }
          }}
          onSendPoint={async (playerId, seatNumbers, text) => {
            await sendPointMessage({
              sessionId: sessionId as Id<'sessions'>,
              toUserId: playerId as Id<'users'>,
              seatNumbers,
              text,
            });
            const recipient = players?.find((p) => p._id === playerId);
            if (recipient && !recipient.deviceId && !recipient.isStoryteller) {
              setFillerShow({ playerName: recipient.displayName, text, seatNumbers, recipientSeat: recipient.seatIndex });
            }
          }}
          onMessage={(player, defaultMessage) => { setMessagingPlayer(player as PlayerRecord); setMessageText(defaultMessage ?? ''); }}
          onSwitchToDay={isGameActive && session?.phase === 'night' ? handleSwitchToDay : undefined}
          round={session?.round ?? 1}
          colors={colors}
          colorScheme={colorScheme}
        />
      </View>

      {/* ── End Day footer — shown on circle tab during day phase ── */}
      {activeTab === 'circle' && isGameActive && session?.phase === 'day' && isStoryteller && (
        <View style={[styles.footer, { paddingBottom: 12 }]}>
          <Pressable
            style={[styles.startBtn, { backgroundColor: '#D97706' }]}
            onPress={handleAdvanceToNight}
          >
            <ThemedText style={styles.startBtnText}>End Day → Night {(session.round ?? 1) + 1}</ThemedText>
          </Pressable>
        </View>
      )}

      {/* ── Footer — only shown on circle tab, hidden once game starts ── */}
      {activeTab === 'circle' && !isGameActive && (
        <View style={[styles.footer, { paddingBottom: isStoryteller ? 8 : 12 }]}>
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
                onPress={handleStartGame}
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
          {!isGameActive && (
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
          )}
          <Pressable style={styles.tabItem} onPress={() => setActiveTab('history')}>
            <Ionicons
              name="chatbubbles-outline"
              size={20}
              color={activeTab === 'history' ? colors.tint : colors.icon}
            />
            <ThemedText style={[styles.tabLabel, { color: activeTab === 'history' ? colors.tint : colors.icon }]}>
              Messages
            </ThemedText>
          </Pressable>
          {isGameActive && (
            <Pressable style={styles.tabItem} onPress={() => setActiveTab('todo')}>
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={activeTab === 'todo' ? colors.tint : colors.icon}
              />
              <ThemedText style={[styles.tabLabel, { color: activeTab === 'todo' ? colors.tint : colors.icon }]}>
                Todo
              </ThemedText>
            </Pressable>
          )}
        </View>
      )}

      {/* ── Player tab bar ────────────────────────────────────────── */}
      {!isStoryteller && (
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
        </View>
      )}

      {/* ── Player action sheet (storyteller) ─────────────────────── */}
      <Modal visible={selectedPlayer !== null && !preAssignPickerVisible && !midGameCharPickerVisible} transparent animationType="fade">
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
            {!isGameActive && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => { setPreAssignPickerVisible(true); }}
                >
                  <Ionicons name="color-wand-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>
                    {selectedPlayer?.character ? 'Change Character' : 'Assign Character'}
                  </ThemedText>
                </Pressable>
              </>
            )}
            {isGameActive && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => setMidGameCharPickerVisible(true)}
                >
                  <Ionicons name="color-wand-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>
                    {selectedPlayer?.character ? 'Change Character' : 'Assign Character'}
                  </ThemedText>
                </Pressable>
              </>
            )}
            {isGameActive && selectedPlayer?.character && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={handleShowToken}
                >
                  <Ionicons name="eye-outline" size={20} color={colors.primary} />
                  <ThemedText style={[styles.actionRowText, { color: colors.primary }]}>Show Token</ThemedText>
                </Pressable>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => { setCharacterInfoTarget(selectedPlayer); setSelectedPlayer(null); }}
                >
                  <Ionicons name="information-circle-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>View Character</ThemedText>
                </Pressable>
                {!selectedPlayer?.isRevealed && (
                  <>
                    <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                    <Pressable
                      style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                      onPress={handleRevealPlayer}
                    >
                      <Ionicons name="megaphone-outline" size={20} color={colors.tint} />
                      <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Reveal to All</ThemedText>
                    </Pressable>
                  </>
                )}
              </>
            )}
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => { setNotesTarget(selectedPlayer); setSelectedPlayer(null); }}
            >
              <Ionicons name="document-text-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Notes</ThemedText>
            </Pressable>
            {isGameActive && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={handleToggleDead}
                >
                  <Ionicons name="skull" size={20} color={selectedPlayer?.isDead ? '#10B981' : '#F97316'} />
                  <ThemedText style={[styles.actionRowText, { color: selectedPlayer?.isDead ? '#10B981' : '#F97316' }]}>
                    {selectedPlayer?.isDead ? 'Mark Alive' : 'Mark Dead'}
                  </ThemedText>
                </Pressable>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={handleToggleMarkedForDeath}
                >
                  <Ionicons name="warning" size={20} color={selectedPlayer?.markedForDeath ? '#10B981' : '#EF4444'} />
                  <ThemedText style={[styles.actionRowText, { color: selectedPlayer?.markedForDeath ? '#10B981' : '#EF4444' }]}>
                    {selectedPlayer?.markedForDeath ? 'Unmark for Death' : 'Mark for Death'}
                  </ThemedText>
                </Pressable>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={handleToggleGhostVoteUsed}
                >
                  <Ionicons name="checkmark-circle" size={20} color={selectedPlayer?.ghostVoteUsed ? '#6B7280' : '#6366F1'} />
                  <ThemedText style={[styles.actionRowText, { color: selectedPlayer?.ghostVoteUsed ? '#6B7280' : '#6366F1' }]}>
                    {selectedPlayer?.ghostVoteUsed ? 'Ghost Vote: Used' : 'Ghost Vote: Available'}
                  </ThemedText>
                </Pressable>
              </>
            )}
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
      <Modal visible={messagingPlayer !== null && !charPickerVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={{ width: '100%' }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 32 }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
              <ThemedText style={styles.modalTitle}>
                {messagingPlayer?.displayName}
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

              {/* Quick-fill wake / sleep */}
              {isGameActive && isStoryteller && (
                <View style={styles.msgOptionsRow}>
                  <Pressable
                    style={[styles.msgOptionBtn, { borderColor: colors.icon }]}
                    onPress={() => setMessageText('Wake up')}
                  >
                    <Ionicons name="sunny-outline" size={14} color={colors.text} />
                    <ThemedText style={[styles.msgOptionText, { color: colors.text }]}>Wake Up</ThemedText>
                  </Pressable>
                  <Pressable
                    style={[styles.msgOptionBtn, { borderColor: colors.icon }]}
                    onPress={() => setMessageText('Go to sleep')}
                  >
                    <Ionicons name="moon-outline" size={14} color={colors.text} />
                    <ThemedText style={[styles.msgOptionText, { color: colors.text }]}>Go to Sleep</ThemedText>
                  </Pressable>
                </View>
              )}

              {/* Option toggles */}
              {isGameActive && isStoryteller && (
                <View style={styles.msgOptionsRow}>
                  <Pressable
                    style={[styles.msgOptionBtn, { borderColor: colors.icon }, messageIncludePoint && { backgroundColor: colors.tint, borderColor: colors.tint }]}
                    onPress={() => setMessageIncludePoint(v => !v)}
                  >
                    <Ionicons name="hand-left-outline" size={14} color={messageIncludePoint ? '#fff' : colors.text} />
                    <ThemedText style={[styles.msgOptionText, { color: messageIncludePoint ? '#fff' : colors.text }]}>Point</ThemedText>
                  </Pressable>
                  {(session?.script?.length ?? 0) > 0 && (
                    <Pressable
                      style={[styles.msgOptionBtn, { borderColor: colors.icon }, messageCharacterIds.length > 0 && { backgroundColor: colors.tint, borderColor: colors.tint }]}
                      onPress={() => { setCharPickerTemp(new Set(messageCharacterIds)); setCharPickerVisible(true); }}
                    >
                      <Ionicons name="eye-outline" size={14} color={messageCharacterIds.length > 0 ? '#fff' : colors.text} />
                      <ThemedText style={[styles.msgOptionText, { color: messageCharacterIds.length > 0 ? '#fff' : colors.text }]}>
                        {messageCharacterIds.length > 0 ? `Tokens (${messageCharacterIds.length})` : 'Tokens'}
                      </ThemedText>
                    </Pressable>
                  )}
                </View>
              )}

              {/* Selected token preview */}
              {messageCharacterIds.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: -4 }}>
                  <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
                    {messageCharacterIds.map((id) => (
                      <View key={id} style={{ alignItems: 'center', gap: 2 }}>
                        <TokenIcon characterId={id} size={44} />
                        <ThemedText style={[styles.msgTokenPreviewName, { color: colors.icon }]}>
                          {charMap.get(id)?.name ?? id}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {/* Inline point-circle */}
              {messageIncludePoint && (
                <>
                  <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
                    Tap seats to highlight
                  </ThemedText>
                  <PointCircle
                    players={circlePlayers}
                    seatCount={seatCount}
                    highlighted={messagePointSeats}
                    onToggle={(i) => setMessagePointSeats((prev) => {
                      const next = new Set(prev);
                      if (next.has(i)) next.delete(i); else next.add(i);
                      return next;
                    })}
                    colors={colors}
                    showCharacters
                  />
                  {messagePointSeats.size > 0 && (
                    <Pressable
                      style={[styles.msgOptionBtn, { borderColor: colors.icon, alignSelf: 'center' }]}
                      onPress={() => {
                        const names = Array.from(messagePointSeats)
                          .sort((a, b) => a - b)
                          .map((i) => circlePlayers.find((p) => p.seatIndex === i)?.displayName)
                          .filter((n): n is string => !!n)
                          .join(' / ');
                        if (!names) return;
                        setMessageText((prev) => (prev.trim() ? `${prev.trim()} ${names}` : names));
                      }}
                    >
                      <Ionicons name="text-outline" size={14} color={colors.text} />
                      <ThemedText style={[styles.msgOptionText, { color: colors.text }]}>
                        Insert Name{messagePointSeats.size > 1 ? 's' : ''}
                      </ThemedText>
                    </Pressable>
                  )}
                </>
              )}

              <View style={styles.modalButtons}>
                <Pressable
                  style={[styles.modalBtn, { borderColor: colors.icon }]}
                  onPress={() => setMessagingPlayer(null)}
                >
                  <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
                </Pressable>
                {(() => {
                  const canSend = !!messageText.trim()
                    || (messageIncludePoint && messagePointSeats.size > 0)
                    || messageCharacterIds.length > 0;
                  return (
                    <Pressable
                      style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, !canSend && styles.startBtnDisabled]}
                      onPress={handleSendMessage}
                      disabled={!canSend}
                    >
                      <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Send</ThemedText>
                    </Pressable>
                  );
                })()}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Character picker modal ────────────────────────────────── */}
      <Modal visible={charPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '80%' }]}>
            <ThemedText style={styles.modalTitle}>Select Tokens</ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {(session?.script ?? []).map((id) => {
                const char = charMap.get(id);
                const selected = charPickerTemp.has(id);
                const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
                return (
                  <Pressable
                    key={id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      selected && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => setCharPickerTemp((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id); else next.add(id);
                      return next;
                    })}
                  >
                    <TokenIcon characterId={id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>
                        {char?.name ?? id}
                      </ThemedText>
                      <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>
                        {char?.team}
                      </ThemedText>
                    </View>
                    {selected && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setCharPickerVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                onPress={() => { setMessageCharacterIds(Array.from(charPickerTemp)); setCharPickerVisible(false); }}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>
                  {charPickerTemp.size > 0 ? `Add ${charPickerTemp.size}` : 'Done'}
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Bluff picker modal ────────────────────────────────────── */}
      <Modal visible={bluffPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '80%' }]}>
            <ThemedText style={styles.modalTitle}>Set Bluffs</ThemedText>
            <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
              Not-in-play good characters the Demon can claim
            </ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {bluffPool.map((id) => {
                const char = charMap.get(id);
                const selected = bluffPickerTemp.has(id);
                const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
                return (
                  <Pressable
                    key={id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      selected && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => setBluffPickerTemp((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id); else next.add(id);
                      return next;
                    })}
                  >
                    <TokenIcon characterId={id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>{char?.name ?? id}</ThemedText>
                      <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>{char?.team}</ThemedText>
                    </View>
                    {selected && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              <Pressable style={[styles.modalBtn, { borderColor: colors.icon }]} onPress={() => setBluffPickerVisible(false)}>
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                onPress={async () => {
                  await setBluffs({ sessionId: sessionId as Id<'sessions'>, bluffs: Array.from(bluffPickerTemp) });
                  setBluffPickerVisible(false);
                }}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>
                  {bluffPickerTemp.size > 0 ? `Set ${bluffPickerTemp.size} Bluff${bluffPickerTemp.size !== 1 ? 's' : ''}` : 'Clear'}
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Fabled / loric picker modal ───────────────────────────── */}
      <Modal visible={fabledPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '80%' }]}>
            <ThemedText style={styles.modalTitle}>
              {fabledPickerFilter === 'fabled' ? 'Fabled' : 'Loric'}
            </ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {fabledPool.filter(c => c.team === fabledPickerFilter).map((char) => {
                const selected = fabledPickerTemp.has(char.id);
                const teamColor = TEAM_COLOR[char.team] ?? colors.tint;
                return (
                  <Pressable
                    key={char.id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      selected && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => setFabledPickerTemp((prev) => {
                      const next = new Set(prev);
                      if (next.has(char.id)) next.delete(char.id); else next.add(char.id);
                      return next;
                    })}
                  >
                    <TokenIcon characterId={char.id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>{char.name}</ThemedText>
                      <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>{char.ability}</ThemedText>
                    </View>
                    {selected && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              <Pressable style={[styles.modalBtn, { borderColor: colors.icon }]} onPress={() => setFabledPickerVisible(false)}>
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                onPress={async () => {
                  await setFabled({ sessionId: sessionId as Id<'sessions'>, fabled: Array.from(fabledPickerTemp) });
                  setFabledPickerVisible(false);
                }}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Done</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Mid-game character change picker ─────────────────────── */}
      <Modal visible={midGameCharPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '85%' }]}>
            <ThemedText style={styles.modalTitle}>
              {selectedPlayer?.character ? 'Change Character' : 'Assign Character'}
            </ThemedText>
            <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
              {selectedPlayer?.displayName} · all script characters
            </ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {(session?.script ?? []).map((id) => {
                const char = charMap.get(id);
                const assignedTo = players?.find((p) => !p.isStoryteller && p.character === id && p._id !== selectedPlayer?._id);
                const isAssignedToMe = selectedPlayer?.character === id;
                const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
                return (
                  <Pressable
                    key={id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      isAssignedToMe && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={async () => {
                      await setPlayerCharacter({ userId: selectedPlayer!._id as Id<'users'>, characterId: id });
                      setMidGameCharPickerVisible(false);
                      setSelectedPlayer(null);
                    }}
                  >
                    <TokenIcon characterId={id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>{char?.name ?? id}</ThemedText>
                      {assignedTo ? (
                        <ThemedText style={[styles.charPickerTeam, { color: '#F97316' }]}>→ {assignedTo.displayName}</ThemedText>
                      ) : (
                        <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>{char?.team}</ThemedText>
                      )}
                    </View>
                    {isAssignedToMe && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              {selectedPlayer?.character && (
                <Pressable
                  style={[styles.modalBtn, { borderColor: '#EF4444' }]}
                  onPress={async () => {
                    await setPlayerCharacter({ userId: selectedPlayer!._id as Id<'users'>, characterId: undefined });
                    setMidGameCharPickerVisible(false);
                    setSelectedPlayer(null);
                  }}
                >
                  <ThemedText style={{ color: '#EF4444', fontWeight: '600' }}>Clear</ThemedText>
                </Pressable>
              )}
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setMidGameCharPickerVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Pre-assign character picker ───────────────────────────── */}
      <Modal visible={preAssignPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '85%' }]}>
            <ThemedText style={styles.modalTitle}>
              {selectedPlayer?.character ? 'Change Character' : 'Assign Character'}
            </ThemedText>
            <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
              {selectedPlayer?.displayName} · bag characters only
            </ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {(session?.bag ?? []).map((id) => {
                const char = charMap.get(id);
                const assignedTo = players?.find((p) => !p.isStoryteller && p.character === id && p._id !== selectedPlayer?._id);
                const isAssignedToMe = selectedPlayer?.character === id;
                const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
                return (
                  <Pressable
                    key={id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      isAssignedToMe && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      !!assignedTo && { opacity: 0.45 },
                      pressed && { opacity: 0.7 },
                    ]}
                    disabled={!!assignedTo}
                    onPress={async () => {
                      await setPlayerCharacter({ userId: selectedPlayer!._id as Id<'users'>, characterId: id });
                      setPreAssignPickerVisible(false);
                      setSelectedPlayer(null);
                    }}
                  >
                    <TokenIcon characterId={id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>{char?.name ?? id}</ThemedText>
                      {assignedTo ? (
                        <ThemedText style={[styles.charPickerTeam, { color: '#EF4444' }]}>→ {assignedTo.displayName}</ThemedText>
                      ) : (
                        <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>{char?.team}</ThemedText>
                      )}
                    </View>
                    {isAssignedToMe && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              {selectedPlayer?.character && (
                <Pressable
                  style={[styles.modalBtn, { borderColor: '#EF4444' }]}
                  onPress={async () => {
                    await setPlayerCharacter({ userId: selectedPlayer!._id as Id<'users'>, characterId: undefined });
                    setPreAssignPickerVisible(false);
                    setSelectedPlayer(null);
                  }}
                >
                  <ThemedText style={{ color: '#EF4444', fontWeight: '600' }}>Clear</ThemedText>
                </Pressable>
              )}
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setPreAssignPickerVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Incoming message modal ─────────────────────────────────── */}
      <Modal visible={currentMessage !== null} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={[styles.messageFrom, { color: colors.icon }]}>
              {currentMessage?.fromPlayerName
                ? `From ${currentMessage.fromPlayerName}`
                : currentMessage?.type === 'token'
                ? 'From the Storyteller'
                : currentMessage?.type === 'point'
                ? 'The Storyteller is pointing…'
                : 'Message from Storyteller'}
            </ThemedText>
            {currentMessage?.type === 'token' && currentMessage.characterId ? (
              <>
                <TokenIcon
                  characterId={currentMessage.characterId}
                  size={110}
                  style={{ alignSelf: 'center' }}
                />
                <ThemedText style={[styles.tokenRevealYouAre, { color: colors.icon }]}>
                  You are the
                </ThemedText>
                <ThemedText style={[styles.tokenRevealName, { color: colors.text }]}>
                  {charMap.get(currentMessage.characterId)?.name ?? '???'}
                </ThemedText>
              </>
            ) : currentMessage?.type === 'point' ? (
              <>
                {!!currentMessage.text && (
                  <ThemedText style={[styles.messageBody, { color: colors.text, marginBottom: 4 }]}>
                    {currentMessage.text}
                  </ThemedText>
                )}
                <PointCircle
                  players={circlePlayers}
                  seatCount={seatCount}
                  highlighted={new Set(currentMessage.seatNumbers ?? [])}
                  colors={colors}
                  showCharacters={isStoryteller}
                  selfSeat={myPlayer?.seatIndex}
                />
              </>
            ) : (
              <ThemedText style={[styles.messageBody, { color: colors.text }]}>
                {currentMessage?.text}
              </ThemedText>
            )}

            {/* Character token row (for point + text messages that include tokens) */}
            {(currentMessage?.characterIds?.length ?? 0) > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ alignSelf: 'center' }}>
                <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 4 }}>
                  {(currentMessage?.characterIds ?? []).map((id) => (
                    <View key={id} style={{ alignItems: 'center', gap: 3 }}>
                      <TokenIcon characterId={id} size={56} />
                      <ThemedText style={[styles.msgTokenRevealName, { color: colors.text }]}>
                        {charMap.get(id)?.name ?? id}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {/* Reply text input (expands when visible) */}
            {replyTextVisible && (
              <>
                <TextInput
                  style={[styles.messageInput, { color: colors.text, borderColor: colors.icon, backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5', marginTop: 12 }]}
                  placeholder="Your reply…"
                  placeholderTextColor={colors.icon}
                  value={replyText}
                  onChangeText={setReplyText}
                  multiline
                  autoFocus
                  textAlignVertical="top"
                />
                <View style={styles.modalButtons}>
                  <Pressable
                    style={[styles.modalBtn, { borderColor: colors.icon }]}
                    onPress={() => { setReplyTextVisible(false); setReplyText(''); }}
                  >
                    <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
                  </Pressable>
                  <Pressable
                    style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, !replyText.trim() && styles.startBtnDisabled]}
                    onPress={handleSendReply}
                    disabled={!replyText.trim()}
                  >
                    <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Send</ThemedText>
                  </Pressable>
                </View>
              </>
            )}

            {/* Primary action row */}
            {!replyTextVisible && (
              <View style={styles.incomingActions}>
                <Pressable
                  style={[styles.gotItBtn, { backgroundColor: colors.primary, flex: 1 }]}
                  onPress={() => {
                    setReplyText('');
                    setReplyTextVisible(false);
                    dismissCurrentMessage();
                  }}
                >
                  <Text style={styles.gotItBtnText}>Got it</Text>
                </Pressable>
              </View>
            )}

            {/* Secondary reply actions (only when not replying) */}
            {!replyTextVisible && (
              <View style={styles.incomingSecondary}>
                {!isStoryteller && isGameActive && isSeated && (
                  <Pressable
                    style={[styles.incomingSecBtn, { borderColor: colors.icon }]}
                    onPress={() => {
                      dismissCurrentMessage();
                      setPlayerPointSeats(new Set());
                      setPlayerPointVisible(true);
                    }}
                  >
                    <Ionicons name="hand-left-outline" size={14} color={colors.text} />
                    <ThemedText style={[styles.incomingSecBtnText, { color: colors.text }]}>Point</ThemedText>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.incomingSecBtn, { borderColor: colors.icon }]}
                  onPress={() => {
                    if (isStoryteller && currentMessage?.fromUserId) {
                      const sender = players?.find(p => p._id === currentMessage.fromUserId);
                      if (sender) {
                        dismissCurrentMessage();
                        setMessagingPlayer(sender as PlayerRecord);
                        setMessageText('');
                        setMessageIncludePoint(false);
                        setMessagePointSeats(new Set());
                        setMessageCharacterIds([]);
                        return;
                      }
                    }
                    // Player inline reply — keep modal open, don't dismiss yet
                    setReplyTextVisible(true);
                  }}
                >
                  <Ionicons name="chatbubble-outline" size={14} color={colors.text} />
                  <ThemedText style={[styles.incomingSecBtnText, { color: colors.text }]}>Reply</ThemedText>
                </Pressable>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Player point-picker modal ──────────────────────────────── */}
      <Modal visible={playerPointVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Point at Players</ThemedText>
            <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
              Tap seats to select, then send to the storyteller
            </ThemedText>
            <TextInput
              style={[styles.messageInput, { color: colors.text, borderColor: colors.icon, backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5', marginBottom: 8 }]}
              placeholder="Add a message (optional)"
              placeholderTextColor={colors.icon}
              value={playerPointText}
              onChangeText={setPlayerPointText}
            />
            <PointCircle
              players={circlePlayers}
              seatCount={seatCount}
              highlighted={playerPointSeats}
              onToggle={(i) => setPlayerPointSeats((prev) => {
                const next = new Set(prev);
                if (next.has(i)) next.delete(i); else next.add(i);
                return next;
              })}
              colors={colors}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setPlayerPointVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, playerPointSeats.size === 0 && styles.startBtnDisabled]}
                onPress={handleSendPlayerPoint}
                disabled={playerPointSeats.size === 0}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Send</ThemedText>
              </Pressable>
            </View>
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
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, !fillerName.trim() && styles.startBtnDisabled]}
                onPress={handleAddFiller}
                disabled={!fillerName.trim()}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Add</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Notes modal ───────────────────────────────────────────── */}
      <Modal visible={notesTarget !== null} transparent animationType="slide">
        <Pressable style={styles.modalOverlay} onPress={() => setNotesTarget(null)}>
          <Pressable style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>
              Notes — {notesTarget?.displayName}
            </ThemedText>
            <ScrollView style={styles.notesList} showsVerticalScrollIndicator={false}>
              {(notes[notesTarget?._id ?? ''] ?? []).length === 0 ? (
                <ThemedText style={[styles.notesEmpty, { color: colors.icon }]}>
                  No notes yet. Add one below.
                </ThemedText>
              ) : (
                (notes[notesTarget?._id ?? ''] ?? []).map((note, idx) => (
                  <View key={idx} style={[styles.noteRow, { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]}>
                    <ThemedText style={[styles.noteText, { color: colors.text }]}>{note}</ThemedText>
                    <Pressable
                      onPress={() => notesTarget && deleteNote(notesTarget._id, idx)}
                      hitSlop={10}
                      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
                    >
                      <Ionicons name="close-circle" size={20} color={colors.icon} />
                    </Pressable>
                  </View>
                ))
              )}
            </ScrollView>
            <TextInput
              style={[styles.messageInput, { color: colors.text, borderColor: colors.icon, backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5', marginTop: 12 }]}
              placeholder="Add a note…"
              placeholderTextColor={colors.icon}
              value={noteInput}
              onChangeText={setNoteInput}
              returnKeyType="done"
              onSubmitEditing={() => notesTarget && addNote(notesTarget._id)}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setNotesTarget(null)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Done</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, !noteInput.trim() && styles.startBtnDisabled]}
                onPress={() => notesTarget && addNote(notesTarget._id)}
                disabled={!noteInput.trim()}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>Add</ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Player action menu (non-storyteller) ─────────────────── */}
      <Modal visible={playerMenuTarget !== null} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setPlayerMenuTarget(null)}>
          <View style={[styles.actionSheet, { backgroundColor: colors.background }]}>
            <ThemedText style={[styles.actionSheetName, { color: colors.text }]}>
              {playerMenuTarget?.displayName}
            </ThemedText>
            {!playerMenuTarget?.isSeatFiller && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => {
                    const target = playerMenuTarget;
                    setPlayerMenuTarget(null);
                    setMessagingPlayer(target);
                    setMessageText('');
                    setMessageIncludePoint(false);
                    setMessagePointSeats(new Set());
                    setMessageCharacterIds([]);
                  }}
                >
                  <Ionicons name="chatbubble-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Message</ThemedText>
                </Pressable>
              </>
            )}
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => { setNotesTarget(playerMenuTarget); setPlayerMenuTarget(null); }}
            >
              <Ionicons name="document-text-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Notes</ThemedText>
            </Pressable>
            {isGameActive && (session?.script?.length ?? 0) > 0 && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => { setGuessPickerTarget(playerMenuTarget); setPlayerMenuTarget(null); }}
                >
                  <Ionicons name="help-circle-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>
                    {playerMenuTarget && guesses[playerMenuTarget._id] ? 'Change Guess' : 'Guess Character'}
                  </ThemedText>
                </Pressable>
              </>
            )}
            {playerMenuTarget?.isRevealed && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => { setCharacterInfoTarget(playerMenuTarget); setPlayerMenuTarget(null); }}
                >
                  <Ionicons name="information-circle-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>View Character</ThemedText>
                </Pressable>
              </>
            )}
            {playerMenuTarget?._id === userId && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={() => {
                    setPlayerMenuTarget(null);
                    handleLeaveSeat();
                  }}
                >
                  <Ionicons name="exit-outline" size={20} color="#EF4444" />
                  <ThemedText style={[styles.actionRowText, { color: '#EF4444' }]}>Leave Seat</ThemedText>
                </Pressable>
              </>
            )}
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, styles.actionRowCancel, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => setPlayerMenuTarget(null)}
            >
              <ThemedText style={[styles.actionRowText, { color: colors.icon }]}>Cancel</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* ── Guess character picker (non-storyteller) ─────────────── */}
      <Modal visible={guessPickerTarget !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background, maxHeight: '80%' }]}>
            <ThemedText style={styles.modalTitle}>
              Guess — {guessPickerTarget?.displayName}
            </ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {(session?.script ?? []).map((id) => {
                const char = charMap.get(id);
                const isSelected = guessPickerTarget ? guesses[guessPickerTarget._id] === id : false;
                const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
                return (
                  <Pressable
                    key={id}
                    style={({ pressed }) => [
                      styles.charPickerRow,
                      { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                      isSelected && { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf4' },
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => {
                      if (guessPickerTarget) saveGuess(guessPickerTarget._id, isSelected ? null : id);
                      setGuessPickerTarget(null);
                    }}
                  >
                    <TokenIcon characterId={id} character={char} size={40} />
                    <View style={{ flex: 1 }}>
                      <ThemedText style={[styles.charPickerName, { color: colors.text }]}>
                        {char?.name ?? id}
                      </ThemedText>
                      <ThemedText style={[styles.charPickerTeam, { color: teamColor }]}>
                        {char?.team}
                      </ThemedText>
                    </View>
                    {isSelected && <Ionicons name="checkmark-circle" size={22} color={colors.tint} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalButtons}>
              {guessPickerTarget && guesses[guessPickerTarget._id] && (
                <Pressable
                  style={[styles.modalBtn, { borderColor: '#EF4444' }]}
                  onPress={() => { if (guessPickerTarget) saveGuess(guessPickerTarget._id, null); setGuessPickerTarget(null); }}
                >
                  <ThemedText style={{ color: '#EF4444', fontWeight: '600' }}>Clear</ThemedText>
                </Pressable>
              )}
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setGuessPickerTarget(null)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Storyteller menu action sheet ─────────────────────────── */}
      <Modal visible={menuVisible} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setMenuVisible(false)}>
          <View style={[styles.actionSheet, { backgroundColor: colors.background }]}>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => { setMenuVisible(false); setSeatsModalVisible(true); }}
            >
              <Ionicons name="people-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Seats</ThemedText>
            </Pressable>
            {isGameActive && (
              <>
                <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
                <Pressable
                  style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
                  onPress={handleRevealAll}
                >
                  <Ionicons name="megaphone-outline" size={20} color={colors.tint} />
                  <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Reveal All</ThemedText>
                </Pressable>
              </>
            )}
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => { setMenuVisible(false); setFabledPickerFilter('fabled'); setFabledPickerTemp(new Set(activeFabled)); setFabledPickerVisible(true); }}
            >
              <Ionicons name="sparkles-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Add Fabled</ThemedText>
            </Pressable>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => { setMenuVisible(false); setFabledPickerFilter('loric'); setFabledPickerTemp(new Set(activeFabled)); setFabledPickerVisible(true); }}
            >
              <Ionicons name="moon-outline" size={20} color={colors.tint} />
              <ThemedText style={[styles.actionRowText, { color: colors.tint }]}>Add Loric</ThemedText>
            </Pressable>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => {
                setMenuVisible(false);
                setResetConfirmVisible(true);
              }}
            >
              <Ionicons name="refresh-outline" size={20} color="#EF4444" />
              <ThemedText style={[styles.actionRowText, { color: '#EF4444' }]}>Reset Game</ThemedText>
            </Pressable>
            <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]} />
            <Pressable
              style={({ pressed }) => [styles.actionRow, styles.actionRowCancel, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => setMenuVisible(false)}
            >
              <ThemedText style={[styles.actionRowText, { color: colors.icon }]}>Cancel</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* ── Seats modal ───────────────────────────────────────────── */}
      <Modal visible={seatsModalVisible} transparent animationType="slide">
        <Pressable style={styles.modalOverlay} onPress={() => setSeatsModalVisible(false)}>
          <Pressable style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Seats</ThemedText>
            <View style={[styles.seatsCodeBlock, { borderColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' }]}>
              <ThemedText style={[styles.seatsCodeLabel, { color: colors.icon }]}>Game Code</ThemedText>
              <ThemedText style={styles.codeText}>{code}</ThemedText>
            </View>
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
            <Pressable
              style={[styles.modalBtn, { borderColor: colors.icon, marginTop: 4 }]}
              onPress={() => setSeatsModalVisible(false)}
            >
              <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Done</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Character info modal ──────────────────────────────────── */}
      <Modal visible={characterInfoTarget !== null} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setCharacterInfoTarget(null)}>
          <Pressable style={[styles.modalBox, { backgroundColor: colors.background }]}>
            {characterInfoTarget?.character && (() => {
              const char = charMap.get(characterInfoTarget.character);
              const teamColor = TEAM_COLOR[char?.team ?? ''] ?? colors.tint;
              return (
                <>
                  <TokenIcon
                    characterId={characterInfoTarget.character}
                    size={100}
                    style={{ alignSelf: 'center', marginBottom: 8 }}
                  />
                  <ThemedText style={[styles.charInfoName, { color: colors.text }]}>
                    {char?.name ?? characterInfoTarget.character}
                  </ThemedText>
                  <View style={[styles.charInfoTeamPill, { backgroundColor: teamColor + '22' }]}>
                    <ThemedText style={[styles.charInfoTeamText, { color: teamColor }]}>
                      {char?.team?.toUpperCase()}
                    </ThemedText>
                  </View>
                  {!!characterInfoTarget.displayName && (
                    <ThemedText style={[styles.charInfoPlayer, { color: colors.icon }]}>
                      {characterInfoTarget.displayName}{characterInfoTarget.isDead ? ' · dead' : ''}
                    </ThemedText>
                  )}
                  <View style={[styles.actionDivider, { backgroundColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0', marginVertical: 4 }]} />
                  <ThemedText style={[styles.charInfoAbility, { color: colors.text }]}>
                    {char?.ability}
                  </ThemedText>
                  {!!char?.flavor && (
                    <ThemedText style={[styles.charInfoFlavor, { color: colors.icon }]}>
                      "{char.flavor}"
                    </ThemedText>
                  )}
                </>
              );
            })()}
            <Pressable
              style={[styles.modalBtn, { borderColor: colors.icon, marginTop: 4 }]}
              onPress={() => setCharacterInfoTarget(null)}
            >
              <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Done</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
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

      {/* ── Reset confirm modal ───────────────────────────────────── */}
      <Modal visible={resetConfirmVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Reset Game?</ThemedText>
            <ThemedText style={[styles.modalBody, { color: colors.icon }]}>
              This will clear all character assignments and return to the lobby. The script and bag will be kept.
            </ThemedText>
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setResetConfirmVisible(false)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnDestructive]}
                onPress={() => {
                  setResetConfirmVisible(false);
                  resetGame({ sessionId: sessionId as Id<'sessions'> });
                }}
              >
                <ThemedText style={styles.modalBtnDestructiveText}>Reset</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Reminder picker modal ────────────────────────────────── */}
      <Modal visible={reminderPickerTarget !== null} transparent animationType="slide">
        <Pressable style={styles.modalOverlay} onPress={() => setReminderPickerTarget(null)}>
          <Pressable style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>
              Add Reminder — {reminderPickerTarget?.displayName}
            </ThemedText>
            <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
              {(() => {
                const demonChars = (session?.bag ?? session?.script ?? [])
                  .map((id) => charMap.get(id))
                  .filter((c): c is NonNullable<typeof c> =>
                    !!c && c.team === 'demon' && (c.reminders ?? []).includes('Dead'));
                if (demonChars.length === 0) return null;
                const color = TEAM_COLOR['demon'] ?? colors.tint;
                return (
                  <View key="pinned-demon" style={styles.remPickerGroup}>
                    <View style={styles.remPickerGroupHeader}>
                      <View style={[styles.remPickerDot, { backgroundColor: color }]} />
                      <ThemedText style={[styles.remPickerCharName, { color }]}>
                        Demon
                      </ThemedText>
                    </View>
                    {demonChars.map((demonChar) => (
                      <Pressable
                        key={demonChar.id}
                        style={({ pressed }) => [
                          styles.remPickerRow,
                          { borderColor: colorScheme === 'dark' ? '#2a2d30' : '#e8e8e8', opacity: pressed ? 0.6 : 1 },
                        ]}
                        onPress={() => {
                          if (!reminderPickerTarget) return;
                          addPlayerReminder({
                            sessionId: sessionId as Id<'sessions'>,
                            targetUserId: reminderPickerTarget._id,
                            text: 'Dead',
                            characterId: demonChar.id,
                          });
                          setReminderPickerTarget(null);
                        }}
                      >
                        <View style={[styles.remPickerSwatch, { backgroundColor: color + '30', borderColor: color }]}>
                          <ThemedText style={[styles.remPickerSwatchText, { color }]}>
                            DEA
                          </ThemedText>
                        </View>
                        <ThemedText style={[styles.remPickerText, { color: colors.text }]}>
                          {demonChars.length > 1 ? `Dead — ${demonChar.name}` : 'Dead'}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                );
              })()}
              {(() => {
                const minionGroups = (session?.bag ?? session?.script ?? []).flatMap((charId) => {
                  const char = charMap.get(charId);
                  if (!char || char.team !== 'minion') return [];
                  const tokens = [
                    ...(char.reminders ?? []),
                    ...(char.remindersGlobal ?? []),
                  ];
                  if (tokens.length === 0) return [];
                  return [{ charId, char, tokens }];
                });
                if (minionGroups.length === 0) return null;
                return (
                  <View key="pinned-minions">
                    {minionGroups.map(({ charId, char, tokens }) => renderReminderGroup(charId, char, tokens))}
                  </View>
                );
              })()}
              {(() => {
                const char = charMap.get('drunk');
                if (!char) return null;
                const drunkColor = TEAM_COLOR[char.team] ?? colors.tint;
                const generalTokens: { text: string; characterId: string; swatch: string; color: string }[] = [
                  { text: 'Drunk', characterId: 'drunk', swatch: 'DRU', color: drunkColor },
                  { text: 'Good', characterId: 'general-good', swatch: 'GD', color: GENERAL_REMINDER_COLOR['general-good'] },
                  { text: 'Evil', characterId: 'general-evil', swatch: 'EV', color: GENERAL_REMINDER_COLOR['general-evil'] },
                ];
                return (
                  <View key="general" style={styles.remPickerGroup}>
                    <View style={styles.remPickerGroupHeader}>
                      <View style={[styles.remPickerDot, { backgroundColor: colors.tint }]} />
                      <ThemedText style={[styles.remPickerCharName, { color: colors.tint }]}>
                        General
                      </ThemedText>
                    </View>
                    {generalTokens.map(({ text, characterId, swatch, color }) => (
                      <Pressable
                        key={characterId}
                        style={({ pressed }) => [
                          styles.remPickerRow,
                          { borderColor: colorScheme === 'dark' ? '#2a2d30' : '#e8e8e8', opacity: pressed ? 0.6 : 1 },
                        ]}
                        onPress={() => {
                          if (!reminderPickerTarget) return;
                          addPlayerReminder({
                            sessionId: sessionId as Id<'sessions'>,
                            targetUserId: reminderPickerTarget._id,
                            text,
                            characterId,
                          });
                          setReminderPickerTarget(null);
                        }}
                      >
                        <View style={[styles.remPickerSwatch, { backgroundColor: color + '30', borderColor: color }]}>
                          <ThemedText style={[styles.remPickerSwatchText, { color }]}>
                            {swatch}
                          </ThemedText>
                        </View>
                        <ThemedText style={[styles.remPickerText, { color: colors.text }]}>
                          {text}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                );
              })()}
              {(session?.bag ?? session?.script ?? []).flatMap((charId) => {
                const char = charMap.get(charId);
                if (!char || char.team === 'minion') return [];
                const tokens = [
                  ...(char.reminders ?? []),
                  ...(char.remindersGlobal ?? []),
                ];
                if (tokens.length === 0) return [];
                return [{ charId, char, tokens }];
              }).map(({ charId, char, tokens }) => renderReminderGroup(charId, char, tokens))}
            </ScrollView>
            <Pressable
              style={[styles.modalBtn, { borderColor: colors.icon, marginTop: 12 }]}
              onPress={() => setReminderPickerTarget(null)}
            >
              <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Cancel</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Reminder automation modal ────────────────────────────── */}
      <Modal visible={reminderAutomation !== null} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setReminderAutomation(null)}>
          <Pressable style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Apply Reminders</ThemedText>
            <ThemedText style={[styles.pointHint, { color: colors.icon }]}>
              After messaging {reminderAutomation?.recipientName}
            </ThemedText>

            {reminderAutomation?.items.map((item, i) => {
              const isChecked = reminderAutomation.checked.has(i);
              const canApply = item.targetPlayer !== null;
              return (
                <Pressable
                  key={i}
                  style={[
                    styles.automationRow,
                    { borderBottomColor: colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0' },
                    !canApply && { opacity: 0.4 },
                  ]}
                  onPress={() => {
                    if (!canApply) return;
                    setReminderAutomation((prev) => {
                      if (!prev) return prev;
                      const next = new Set(prev.checked);
                      if (next.has(i)) next.delete(i); else next.add(i);
                      return { ...prev, checked: next };
                    });
                  }}
                  disabled={!canApply}
                >
                  <TokenIcon characterId={item.suggestion.reminderCharacterId} size={36} />
                  <View style={{ flex: 1 }}>
                    <ThemedText style={[styles.automationReminderText, { color: colors.text }]}>
                      {item.suggestion.reminderText}
                    </ThemedText>
                    <ThemedText style={[styles.automationTarget, { color: canApply ? colors.tint : colors.icon }]}>
                      {canApply
                        ? `→ ${item.targetPlayer!.displayName} (${item.targetCharName})`
                        : `${item.targetCharName} — no player assigned`}
                    </ThemedText>
                  </View>
                  {canApply && (
                    <Ionicons
                      name={isChecked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={isChecked ? colors.tint : colors.icon}
                    />
                  )}
                </Pressable>
              );
            })}

            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: colors.icon }]}
                onPress={() => setReminderAutomation(null)}
              >
                <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Skip</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary, borderColor: colors.primary },
                  (reminderAutomation?.checked.size ?? 0) === 0 && styles.startBtnDisabled]}
                disabled={(reminderAutomation?.checked.size ?? 0) === 0}
                onPress={async () => {
                  if (!reminderAutomation) return;
                  await Promise.all(
                    Array.from(reminderAutomation.checked).map((i) => {
                      const item = reminderAutomation.items[i];
                      if (!item.targetPlayer) return Promise.resolve();
                      return addPlayerReminder({
                        sessionId: sessionId as Id<'sessions'>,
                        targetUserId: item.targetPlayer._id,
                        text: item.suggestion.reminderText,
                        characterId: item.suggestion.reminderCharacterId,
                      });
                    }),
                  );
                  setReminderAutomation(null);
                }}
              >
                <ThemedText style={{ color: '#fff', fontWeight: '700' }}>
                  Apply {(reminderAutomation?.checked.size ?? 0) > 0
                    ? `(${reminderAutomation!.checked.size})`
                    : ''}
                </ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Filler show modal ─────────────────────────────────────── */}
      <Modal visible={fillerShow !== null} animationType="fade" statusBarTranslucent>
        <View style={styles.fillerShowRoot}>
          <Text style={styles.fillerShowFor}>
            {fillerShow?.playerName?.toUpperCase()}
          </Text>

          {fillerShow?.seatNumbers !== undefined ? (
            <>
              {!!fillerShow.text && (
                <Text style={styles.fillerShowText}>{fillerShow.text}</Text>
              )}
              {fillerShow.characterIds?.length ? (
                <View style={styles.fillerShowTokens}>
                  {fillerShow.characterIds.map((id) => (
                    <View key={id} style={styles.fillerShowTokenItem}>
                      <TokenIcon characterId={id} size={120} />
                      <Text style={styles.fillerShowTokenName}>
                        {charMap.get(id)?.name ?? id}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <PointCircle
                players={circlePlayers}
                seatCount={seatCount}
                highlighted={new Set(fillerShow.seatNumbers)}
                colors={Colors.dark}
                showCharacters={false}
                selfSeat={fillerShow.recipientSeat}
              />
            </>
          ) : fillerShow?.characterIds?.length ? (
            <>
              <View style={styles.fillerShowTokens}>
                {fillerShow.characterIds.map((id) => (
                  <View key={id} style={styles.fillerShowTokenItem}>
                    <TokenIcon characterId={id} size={120} />
                    <Text style={styles.fillerShowTokenName}>
                      {charMap.get(id)?.name ?? id}
                    </Text>
                  </View>
                ))}
              </View>
              {!!fillerShow.text && (
                <Text style={styles.fillerShowText}>{fillerShow.text}</Text>
              )}
            </>
          ) : (
            <Text style={styles.fillerShowBigText}>{fillerShow?.text}</Text>
          )}

          <Pressable
            style={styles.fillerDoneBtn}
            onPress={() => setFillerShow(null)}
          >
            <Text style={styles.fillerDoneBtnText}>Done</Text>
          </Pressable>
        </View>
      </Modal>

    </View>
    </CharacterProvider>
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
  menuBtn: {
    position: 'absolute',
    right: 16,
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
  tokenBubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE_R },
  bubbleWrap: {
    width: BUBBLE,
    height: BUBBLE,
    position: 'relative',
  },
  deadOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderRadius: BUBBLE_R,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deadName: { opacity: 0.45 },
  seatNote: { fontSize: 9, opacity: 0.7, textAlign: 'center', maxWidth: WRAP_W },
  markedForDeathBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guessBadge: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#6366F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guessBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  automationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    width: '100%',
  },
  automationToken: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  automationReminderText: {
    fontSize: 15,
    fontWeight: '600',
  },
  automationTarget: {
    fontSize: 12,
    marginTop: 1,
  },
  ghostVoteAvailableLabel: {
    fontSize: 8,
    color: '#6B7280',
    textAlign: 'center',
    maxWidth: WRAP_W,
  },
  playerNameOverlay: {
    position: 'absolute',
    top: 2,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  playerNameOverlayText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    maxWidth: BUBBLE,
    textAlign: 'center',
  },
  charNameOverlay: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  charNameOverlayText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    maxWidth: BUBBLE,
    textAlign: 'center',
  },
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

  // Got it button (incoming message modal)
  gotItBtn: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gotItBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },

  // Acknowledgment receipt chips (storyteller)
  receiptsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  receiptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  receiptText: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 100,
  },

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

  // Point circle
  pointSeatWrap: { position: 'absolute', alignItems: 'center', width: POINT_WRAP },
  pointBubble: {
    width: POINT_BUBBLE,
    height: POINT_BUBBLE,
    borderRadius: POINT_BUBBLE_R,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointBubbleHL: { borderWidth: 3, borderColor: '#F97316', backgroundColor: '#F9731666' },
  pointBubbleSelf: { borderWidth: 3, borderColor: '#3B82F6' },
  pointInitial: { color: '#fff', fontSize: 13, fontWeight: '700' },
  pointName: { fontSize: 9, textAlign: 'center', marginTop: 2, maxWidth: POINT_WRAP },
  pointHint: { fontSize: 12, textAlign: 'center' },
  msgOptionsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  msgOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  msgOptionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  msgTokenPreview: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  msgTokenPreviewName: {
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 52,
  },
  msgTokenReveal: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  msgTokenRevealName: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 64,
  },
  charPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  charPickerToken: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  charPickerName: {
    fontSize: 14,
    fontWeight: '600',
  },
  charPickerTeam: {
    fontSize: 11,
    textTransform: 'capitalize',
    marginTop: 1,
  },
  notesList: { maxHeight: 200, width: '100%' },
  notesEmpty: { fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noteText: { flex: 1, fontSize: 14, lineHeight: 20 },
  incomingActions: {
    flexDirection: 'row',
    marginTop: 16,
    gap: 8,
  },
  incomingSecondary: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 10,
  },
  incomingSecBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  incomingSecBtnText: { fontSize: 13, fontWeight: '600' },
  pointPlayerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    alignSelf: 'center',
  },
  pointPlayerBtnText: { fontSize: 14, fontWeight: '700' },

  // Token reveal modal
  tokenRevealImg: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignSelf: 'center',
    marginVertical: 14,
  },
  tokenRevealYouAre: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 4,
  },
  tokenRevealName: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },

  seatsCodeBlock: {
    alignItems: 'center',
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    width: '100%',
    gap: 4,
  },
  seatsCodeLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },

  charInfoToken: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignSelf: 'center',
    marginBottom: 8,
  },
  charInfoName: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  charInfoTeamPill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 4,
  },
  charInfoTeamText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  charInfoPlayer: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  charInfoAbility: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  charInfoFlavor: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    fontStyle: 'italic',
    marginTop: 6,
  },

  phasePill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
  },
  phasePillText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // Bottom-left bluff / fabled panel
  bottomLeftPanel: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    gap: 8,
  },
  panelLabel: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  panelTokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  panelToken: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },

  // Nominations center display
  nominationsCenter: {
    position: 'absolute',
    width: 120,
    height: 72,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  nominationsLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#EF4444',
  },
  nominationsCount: {
    fontSize: 36,
    fontWeight: '800',
    color: '#EF4444',
    lineHeight: 40,
  },

  // Reminder tokens on circle
  remToken: {
    position: 'absolute',
    width: REM,
    height: REM,
    borderRadius: REM_R,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: -1,
  },
  remTokenText: {
    fontSize: 6,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  remTokenImg: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  remPlus: {
    position: 'absolute',
    width: REM,
    height: REM,
    borderRadius: REM_R,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remPlusText: {
    fontSize: 16,
    lineHeight: 18,
    fontWeight: '300',
  },

  // Reminder picker modal
  remPickerGroup: {
    marginBottom: 12,
  },
  remPickerGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  remPickerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  remPickerCharName: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  remPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  remPickerSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remPickerSwatchText: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  remPickerText: {
    fontSize: 14,
    flex: 1,
  },

  // Filler full-screen show modal
  fillerShowRoot: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 28,
  },
  fillerShowFor: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.5)',
  },
  fillerShowBigText: {
    fontSize: 34,
    fontWeight: '700',
    textAlign: 'center',
    color: '#fff',
    lineHeight: 44,
  },
  fillerShowText: {
    fontSize: 20,
    textAlign: 'center',
    color: '#fff',
    lineHeight: 28,
  },
  fillerShowTokens: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 28,
  },
  fillerShowTokenItem: {
    alignItems: 'center',
    gap: 10,
  },
  fillerShowTokenImg: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  fillerShowTokenName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  fillerDoneBtn: {
    marginTop: 8,
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  fillerDoneBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
