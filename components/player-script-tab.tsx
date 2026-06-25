import { Image, SectionList, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CHARACTERS } from '@/constants/characters';
import { Colors } from '@/constants/theme';
import TOKEN_IMAGES from '@/constants/token-images';

// ─── Constants ────────────────────────────────────────────────────────────────

const TEAM_ORDER = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller', 'fabled', 'loric'];

const TEAM_LABEL: Record<string, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
  fabled: 'Fabled',
  loric: 'Loric',
};

const TEAM_COLOR: Record<string, string> = {
  townsfolk: '#0a7ea4',
  outsider: '#6366F1',
  minion: '#F97316',
  demon: '#EF4444',
  traveller: '#10B981',
  fabled: '#F59E0B',
  loric: '#14B8A6',
};

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  script: string[];
  scriptName?: string;
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
};

// ─── Component ────────────────────────────────────────────────────────────────

export function PlayerScriptTab({ script, scriptName, colors, colorScheme }: Props) {
  const scriptSet = new Set(script);

  const sections = TEAM_ORDER
    .map((team) => ({
      title: team,
      data: CHARACTERS
        .filter((c) => c.team === team && scriptSet.has(c.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((s) => s.data.length > 0);

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';
  const sectionBg = colorScheme === 'dark' ? '#1e2123' : '#ebebeb';

  if (script.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          The storyteller hasn't set up the script yet.
        </ThemedText>
      </View>
    );
  }

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: colors.background }}
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled
      ListHeaderComponent={
        scriptName ? (
          <View style={[styles.header, { borderBottomColor: borderColor }]}>
            <ThemedText style={[styles.scriptName, { color: colors.text }]}>
              {scriptName}
            </ThemedText>
          </View>
        ) : null
      }
      renderSectionHeader={({ section }) => {
        const accent = TEAM_COLOR[section.title] ?? colors.tint;
        return (
          <View style={[styles.sectionHeader, { backgroundColor: sectionBg, borderLeftColor: accent }]}>
            <ThemedText style={[styles.sectionTitle, { color: accent }]}>
              {(TEAM_LABEL[section.title] ?? section.title).toUpperCase()}
            </ThemedText>
            <ThemedText style={[styles.sectionCount, { color: colors.icon }]}>
              {section.data.length}
            </ThemedText>
          </View>
        );
      }}
      renderItem={({ item }) => {
        const token = TOKEN_IMAGES[item.id];
        return (
          <View
            style={[
              styles.row,
              { borderBottomColor: borderColor, backgroundColor: colors.background },
            ]}
          >
            <View style={styles.tokenWrap}>
              {token ? (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                <Image source={token as any} style={styles.tokenImg} />
              ) : (
                <View
                  style={[
                    styles.tokenPlaceholder,
                    { backgroundColor: (TEAM_COLOR[item.team] ?? '#888') + '33' },
                  ]}
                />
              )}
            </View>
            <View style={styles.info}>
              <ThemedText style={[styles.charName, { color: colors.text }]}>
                {item.name}
              </ThemedText>
              <ThemedText
                style={[styles.ability, { color: colors.icon }]}
                numberOfLines={4}
              >
                {item.ability}
              </ThemedText>
            </View>
          </View>
        );
      }}
      contentContainerStyle={styles.listContent}
    />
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

  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scriptName: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderLeftWidth: 3,
  },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  sectionCount: { fontSize: 11, fontWeight: '500' },

  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tokenWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    flexShrink: 0,
    marginTop: 2,
  },
  tokenImg: { width: 44, height: 44 },
  tokenPlaceholder: { width: 44, height: 44, borderRadius: 22 },
  info: { flex: 1 },
  charName: { fontSize: 14, fontWeight: '700', marginBottom: 3 },
  ability: { fontSize: 13, lineHeight: 18 },

  listContent: { paddingBottom: 16 },
});
