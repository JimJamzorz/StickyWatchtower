import { useRouter } from 'expo-router';
import { useMutation, useQuery } from 'convex/react';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/convex/_generated/api';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function HomeScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  const [displayName, setDisplayName] = useState('');
  const [gameCode, setGameCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (Platform.OS === 'ios') {
        const { getIosIdForVendorAsync } = await import('expo-application');
        setDeviceId(await getIosIdForVendorAsync());
      } else if (Platform.OS === 'android') {
        const { getAndroidId } = await import('expo-application');
        setDeviceId(getAndroidId());
      } else {
        // Web: persist a UUID in localStorage
        const KEY = 'swt_device_id';
        let id = localStorage.getItem(KEY);
        if (!id) {
          id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          localStorage.setItem(KEY, id);
        }
        setDeviceId(id);
      }
    }
    load();
  }, []);

  const activeSession = useQuery(
    api.sessions.findActiveSession,
    deviceId ? { deviceId } : 'skip',
  );

  const createSession = useMutation(api.sessions.createSession);
  const joinSession = useMutation(api.sessions.joinSession);

  const canJoin = !loading && displayName.trim().length > 0 && gameCode.trim().length > 0;
  const canCreate = !loading && displayName.trim().length > 0;

  async function handleJoin() {
    if (!canJoin) return;
    setLoading(true);
    try {
      const { sessionId, userId } = await joinSession({
        displayName: displayName.trim(),
        code: gameCode.trim(),
        deviceId: deviceId ?? undefined,
      });
      router.push({
        pathname: '/(tabs)/game',
        params: { sessionId, userId, code: gameCode.trim(), role: 'player' },
      });
    } catch (e: unknown) {
      Alert.alert('Could not join', e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  async function handleBeStoryteller() {
    if (!canCreate) return;
    setLoading(true);
    try {
      const { sessionId, userId, code } = await createSession({
        displayName: displayName.trim(),
        deviceId: deviceId ?? undefined,
      });
      router.push({
        pathname: '/(tabs)/game',
        params: { sessionId, userId, code, role: 'storyteller' },
      });
    } catch (e: unknown) {
      Alert.alert('Could not create session', e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  function handleRejoin() {
    if (!activeSession) return;
    router.push({
      pathname: '/(tabs)/game',
      params: {
        sessionId: activeSession.sessionId,
        userId: activeSession.userId,
        code: activeSession.code,
        role: activeSession.role,
      },
    });
  }

  const inputStyle = [
    styles.input,
    {
      color: colors.text,
      borderColor: colors.icon,
      backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5',
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.container}>
          <View style={styles.header}>
            <ThemedText type="title" style={styles.title}>
              Sticky Watchtower
            </ThemedText>
          </View>

          {/* Rejoin card */}
          {activeSession && (
            <Pressable
              style={[
                styles.rejoinCard,
                { backgroundColor: colorScheme === 'dark' ? '#1a2a1a' : '#f0faf0', borderColor: '#10B981' },
              ]}
              onPress={handleRejoin}
            >
              <View style={styles.rejoinLeft}>
                <ThemedText style={[styles.rejoinLabel, { color: '#10B981' }]}>
                  RESUME GAME
                </ThemedText>
                <ThemedText style={[styles.rejoinCode, { color: colors.text }]}>
                  {activeSession.code}
                </ThemedText>
                <ThemedText style={[styles.rejoinName, { color: colors.icon }]}>
                  {activeSession.role === 'storyteller' ? 'Storyteller' : 'Player'} · {activeSession.displayName}
                </ThemedText>
              </View>
              <ThemedText style={[styles.rejoinChevron, { color: '#10B981' }]}>›</ThemedText>
            </Pressable>
          )}

          <View style={styles.form}>
            <ThemedText type="defaultSemiBold" style={styles.label}>
              Display Name
            </ThemedText>
            <TextInput
              style={inputStyle}
              placeholder="Enter your name"
              placeholderTextColor={colors.icon}
              value={displayName}
              onChangeText={setDisplayName}
              autoCapitalize="words"
              returnKeyType="next"
              editable={!loading}
            />

            <View style={styles.divider} />

            <ThemedText type="defaultSemiBold" style={styles.label}>
              Game Code
            </ThemedText>
            <TextInput
              style={[inputStyle, styles.codeInput]}
              placeholder="Enter code to join"
              placeholderTextColor={colors.icon}
              value={gameCode}
              onChangeText={(t) => setGameCode(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={canJoin ? handleJoin : undefined}
              editable={!loading}
            />

            <Pressable
              style={[styles.button, styles.joinButton, !canJoin && styles.buttonDisabled]}
              onPress={handleJoin}
              disabled={!canJoin}>
              <ThemedText style={[styles.buttonText, styles.joinButtonText]}>
                {loading ? 'Joining…' : 'Join Game'}
              </ThemedText>
            </Pressable>

            <View style={styles.orRow}>
              <View style={[styles.orLine, { backgroundColor: colors.icon }]} />
              <ThemedText style={[styles.orText, { color: colors.icon }]}>or</ThemedText>
              <View style={[styles.orLine, { backgroundColor: colors.icon }]} />
            </View>

            <Pressable
              style={[
                styles.button,
                styles.storytellerButton,
                { borderColor: colors.tint },
                !canCreate && styles.buttonDisabled,
              ]}
              onPress={handleBeStoryteller}
              disabled={!canCreate}>
              <ThemedText style={[styles.buttonText, { color: colors.tint }]}>
                {loading ? 'Creating…' : 'Be the Storyteller'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'center',
    gap: 32,
  },
  header: { alignItems: 'center' },
  title: { fontSize: 36, lineHeight: 44, textAlign: 'center' },

  // Rejoin card
  rejoinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  rejoinLeft: { flex: 1, gap: 2 },
  rejoinLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  rejoinCode: { fontSize: 28, fontWeight: '800', letterSpacing: 6 },
  rejoinName: { fontSize: 13 },
  rejoinChevron: { fontSize: 32, fontWeight: '300', marginLeft: 8 },

  // Form
  form: { gap: 10 },
  label: { marginBottom: 2 },
  input: {
    height: 50,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  codeInput: { letterSpacing: 2, fontSize: 18, fontWeight: '600' },
  divider: { height: 20 },
  button: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  joinButton: { backgroundColor: '#0a7ea4' },
  storytellerButton: { borderWidth: 2 },
  buttonDisabled: { opacity: 0.35 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  joinButtonText: { color: '#fff' },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 4,
  },
  orLine: { flex: 1, height: 1, opacity: 0.4 },
  orText: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
});
