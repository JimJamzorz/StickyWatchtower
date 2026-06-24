import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function GameScreen() {
  const { code, role } = useLocalSearchParams<{ code: string; role: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <ThemedText type="defaultSemiBold" style={{ color: colors.icon }}>
          {role === 'storyteller' ? 'Storyteller' : 'Player'}
        </ThemedText>
        <ThemedText type="title" style={styles.code}>
          {code}
        </ThemedText>
        <ThemedText style={{ color: colors.icon }}>Waiting for players…</ThemedText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  code: {
    fontSize: 48,
    letterSpacing: 8,
  },
});
