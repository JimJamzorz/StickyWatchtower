import { useState } from 'react';
import { Modal, Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from 'convex/react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { useCharacters } from '@/components/character-context';
import { ThemedText } from '@/components/themed-text';
import { TokenIcon } from '@/components/token-icon';
import { Colors } from '@/constants/theme';
import { type Character } from '@/constants/characters';

// ─── Bag composition ──────────────────────────────────────────────────────────

type BagComposition = { townsfolk: number; outsider: number; minion: number; demon: number };

function getBaseComposition(n: number): BagComposition {
  if (n <= 5) return { townsfolk: 3, outsider: 0, minion: 1, demon: 1 };
  if (n === 6) return { townsfolk: 3, outsider: 1, minion: 1, demon: 1 };
  if (n <= 9) return { townsfolk: 5, outsider: n - 7, minion: 1, demon: 1 };
  if (n <= 12) return { townsfolk: 7, outsider: n - 10, minion: 2, demon: 1 };
  if (n <= 15) return { townsfolk: 9, outsider: n - 13, minion: 3, demon: 1 };
  return { townsfolk: 9, outsider: 2, minion: 3, demon: 1 };
}

function applyAdj(base: BagComposition, adj: number): BagComposition {
  return {
    townsfolk: Math.max(0, base.townsfolk - adj),
    outsider: Math.max(0, base.outsider + adj),
    minion: base.minion,
    demon: base.demon,
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BAG_TEAMS = ['townsfolk', 'outsider', 'minion', 'demon'] as const;
type BagTeam = (typeof BAG_TEAMS)[number];
type SectionTeam = BagTeam | 'traveller';
const SELECTABLE_TEAMS = [...BAG_TEAMS, 'traveller'] as const;

const TEAM_LABEL: Record<SectionTeam, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
};

const TEAM_COLOR: Record<string, string> = {
  townsfolk: '#0a7ea4',
  outsider: '#6366F1',
  minion: '#F97316',
  demon: '#EF4444',
  traveller: '#10B981',
};

const BLUFF_COLOR = '#F59E0B';

// Travellers aren't part of the seat-count formula — required stays null so
// they're shown as an optional "N selected" section instead of "N / required".
type SectionData = { title: SectionTeam; data: Character[]; required: number | null };

// ─── Props ────────────────────────────────────────────────────────────────────

type BagTabProps = {
  sessionId: Id<'sessions'>;
  seatCount: number;
  script: string[];
  currentBag: string[];
  currentBluffs: string[];
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
};

// ─── Component ────────────────────────────────────────────────────────────────

export function BagTab({
  sessionId,
  seatCount,
  script,
  currentBag,
  currentBluffs,
  colors,
  colorScheme,
}: BagTabProps) {
  const { characters, characterMap } = useCharacters();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(currentBag));
  const [bluffsSelected, setBluffsSelected] = useState<Set<string>>(() => new Set(currentBluffs));
  const [outsiderAdj, setOutsiderAdj] = useState(0);
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [chartVisible, setChartVisible] = useState(false);

  function toggleSection(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const setBag = useMutation(api.sessions.setBag);
  const setBluffs = useMutation(api.sessions.setBluffs);

  const base = getBaseComposition(seatCount);
  const comp = applyAdj(base, outsiderAdj);

  const scriptSet = new Set(script);

  const requiredSections: SectionData[] = BAG_TEAMS
    .map((team) => ({
      title: team as SectionTeam,
      required: comp[team] as number | null,
      data: characters.filter((c) => c.team === team && scriptSet.has(c.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((s) => s.data.length > 0);

  const travellerData = characters
    .filter((c) => c.team === 'traveller' && scriptSet.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sections: SectionData[] = [
    ...requiredSections,
    ...(travellerData.length > 0 ? [{ title: 'traveller' as SectionTeam, required: null, data: travellerData }] : []),
  ];

  // Good chars from script not already in the bag — valid bluff pool
  const bluffPool = characters.filter(
    (c) => (c.team === 'townsfolk' || c.team === 'outsider') && scriptSet.has(c.id) && !selected.has(c.id),
  ).sort((a, b) => a.name.localeCompare(b.name));

  function handleShuffle() {
    const next = new Set<string>();
    for (const section of sections) {
      if (section.required === null) continue; // travellers: leave to the storyteller's manual pick
      const pool = [...section.data];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const needed = section.required;
      for (let i = 0; i < Math.min(needed, pool.length); i++) {
        next.add(pool[i].id);
      }
    }
    // Preserve any travellers already chosen — shuffle only touches the core bag
    for (const id of selected) {
      if (characterMap.get(id)?.team === 'traveller') next.add(id);
    }
    setSelected(next);

    // Pick 3 random bluffs from remaining good chars not in the new bag
    const remaining = characters.filter(
      (c) => (c.team === 'townsfolk' || c.team === 'outsider') && scriptSet.has(c.id) && !next.has(c.id),
    );
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    setBluffsSelected(new Set(remaining.slice(0, 3).map((c) => c.id)));
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    // Remove from bluffs if it's being added to the bag
    setBluffsSelected((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function toggleBluff(id: string) {
    setBluffsSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function countFor(team: SectionTeam) {
    return sections
      .find((s) => s.title === team)
      ?.data.filter((c) => selected.has(c.id)).length ?? 0;
  }

  const totalSelected = BAG_TEAMS.reduce((sum, t) => sum + countFor(t), 0);
  const totalRequired = comp.townsfolk + comp.outsider + comp.minion + comp.demon;
  const travellerSelected = countFor('traveller');
  const isComplete =
    BAG_TEAMS.every((t) => countFor(t) === comp[t]) && totalSelected === totalRequired;

  async function handleSave() {
    setSaving(true);
    try {
      const validIds = Array.from(selected).filter((id) => {
        const char = characterMap.get(id);
        return char && (SELECTABLE_TEAMS as readonly string[]).includes(char.team) && scriptSet.has(id);
      });
      await setBag({ sessionId, bag: validIds });
      await setBluffs({ sessionId, bluffs: Array.from(bluffsSelected) });
    } finally {
      setSaving(false);
    }
  }

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';
  const sectionBg = colorScheme === 'dark' ? '#1e2123' : '#ebebeb';

  if (script.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
          Set up the Script tab first, then come back to build the bag.
        </ThemedText>
      </View>
    );
  }

  const bluffsCollapsed = collapsed.has('bluffs');

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SectionList
        sections={sections.map((s) => ({ ...s, data: collapsed.has(s.title) ? [] : s.data }))}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        ListHeaderComponent={
          <View style={[styles.listHeader, { backgroundColor: colors.background, borderBottomColor: borderColor }]}>
            <View style={styles.titleRow}>
              <ThemedText style={[styles.compTitle, { color: colors.text }]}>
                {seatCount} Players
              </ThemedText>
              <Pressable
                style={({ pressed }) => [styles.chartBtn, { borderColor: colors.icon, opacity: pressed ? 0.6 : 1 }]}
                onPress={() => setChartVisible(true)}
              >
                <Ionicons name="grid-outline" size={14} color={colors.icon} />
                <ThemedText style={[styles.chartBtnText, { color: colors.icon }]}>Chart</ThemedText>
              </Pressable>
            </View>
            <View style={styles.compRow}>
              <ThemedText style={[styles.compChip, { color: TEAM_COLOR.townsfolk }]}>
                {comp.townsfolk} Townsfolk
              </ThemedText>
              <View style={styles.outsiderChip}>
                <Pressable
                  onPress={() => setOutsiderAdj((a) => Math.max(-base.outsider, a - 1))}
                  hitSlop={8}
                  style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
                >
                  <ThemedText style={[styles.adjBtn, { color: TEAM_COLOR.outsider }]}>−</ThemedText>
                </Pressable>
                <ThemedText style={[styles.compChip, { color: TEAM_COLOR.outsider }]}>
                  {comp.outsider} Outsider{comp.outsider !== 1 ? 's' : ''}
                </ThemedText>
                <Pressable
                  onPress={() => setOutsiderAdj((a) => Math.min(2, a + 1))}
                  hitSlop={8}
                  style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
                >
                  <ThemedText style={[styles.adjBtn, { color: TEAM_COLOR.outsider }]}>+</ThemedText>
                </Pressable>
              </View>
              <ThemedText style={[styles.compChip, { color: TEAM_COLOR.minion }]}>
                {comp.minion} Minion{comp.minion !== 1 ? 's' : ''}
              </ThemedText>
              <ThemedText style={[styles.compChip, { color: TEAM_COLOR.demon }]}>
                {comp.demon} Demon
              </ThemedText>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => {
          const count = countFor(section.title);
          const accent = TEAM_COLOR[section.title];
          const done = section.required !== null && count === section.required;
          const isCollapsed = collapsed.has(section.title);
          return (
            <Pressable
              style={[styles.sectionHeader, { backgroundColor: sectionBg, borderLeftColor: accent }]}
              onPress={() => toggleSection(section.title)}
            >
              <ThemedText style={[styles.sectionTitle, { color: accent }]}>
                {TEAM_LABEL[section.title].toUpperCase()}
              </ThemedText>
              <View style={styles.sectionRight}>
                <ThemedText style={[styles.sectionCount, { color: done ? accent : colors.icon }]}>
                  {section.required !== null ? `${count} / ${section.required}${done ? ' ✓' : ''}` : `${count} selected`}
                </ThemedText>
                <Ionicons
                  name={isCollapsed ? 'chevron-forward' : 'chevron-down'}
                  size={14}
                  color={colors.icon}
                />
              </View>
            </Pressable>
          );
        }}
        renderItem={({ item }) => {
          const isSelected = selected.has(item.id);
          const team = item.team as SectionTeam;
          return (
            <Pressable
              style={({ pressed }) => [
                styles.charRow,
                {
                  backgroundColor: colors.background,
                  borderBottomColor: borderColor,
                  opacity: pressed ? 0.7 : 1,
                },
                isSelected && {
                  backgroundColor: colorScheme === 'dark' ? '#1a2230' : '#f0f7fc',
                },
              ]}
              onPress={() => toggle(item.id)}
            >
              <TokenIcon characterId={item.id} character={item} size={44} dimmed={!isSelected} />
              <View style={styles.charInfo}>
                <ThemedText style={styles.charName}>{item.name}</ThemedText>
                <ThemedText style={[styles.charAbility, { color: colors.icon }]} numberOfLines={2}>
                  {item.ability}
                </ThemedText>
              </View>
              {isSelected && (
                <ThemedText style={[styles.selectedMark, { color: TEAM_COLOR[team] }]}>✓</ThemedText>
              )}
            </Pressable>
          );
        }}
        ListFooterComponent={
          bluffPool.length > 0 ? (
            <View>
              {/* Bluffs section header */}
              <Pressable
                style={[styles.sectionHeader, { backgroundColor: sectionBg, borderLeftColor: BLUFF_COLOR }]}
                onPress={() => toggleSection('bluffs')}
              >
                <ThemedText style={[styles.sectionTitle, { color: BLUFF_COLOR }]}>BLUFFS</ThemedText>
                <View style={styles.sectionRight}>
                  <ThemedText style={[styles.sectionCount, { color: bluffsSelected.size > 0 ? BLUFF_COLOR : colors.icon }]}>
                    {bluffsSelected.size} selected
                  </ThemedText>
                  <Ionicons
                    name={bluffsCollapsed ? 'chevron-forward' : 'chevron-down'}
                    size={14}
                    color={colors.icon}
                  />
                </View>
              </Pressable>

              {!bluffsCollapsed && bluffPool.map((item) => {
                const isBluff = bluffsSelected.has(item.id);
                return (
                  <Pressable
                    key={item.id}
                    style={({ pressed }) => [
                      styles.charRow,
                      {
                        backgroundColor: colors.background,
                        borderBottomColor: borderColor,
                        opacity: pressed ? 0.7 : 1,
                      },
                      isBluff && {
                        backgroundColor: colorScheme === 'dark' ? '#2a2210' : '#fffbeb',
                      },
                    ]}
                    onPress={() => toggleBluff(item.id)}
                  >
                    <TokenIcon characterId={item.id} character={item} size={44} dimmed={!isBluff} />
                    <View style={styles.charInfo}>
                      <ThemedText style={styles.charName}>{item.name}</ThemedText>
                      <ThemedText style={[styles.charAbility, { color: colors.icon }]} numberOfLines={2}>
                        {item.ability}
                      </ThemedText>
                    </View>
                    {isBluff && (
                      <ThemedText style={[styles.selectedMark, { color: BLUFF_COLOR }]}>✓</ThemedText>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ) : null
        }
        contentContainerStyle={styles.listContent}
      />

      {/* Sticky footer */}
      <View style={[styles.saveBar, { borderTopColor: borderColor, backgroundColor: colors.background }]}>
        {isComplete ? (
          <ThemedText style={[styles.statusText, { color: '#10B981' }]}>
            Bag complete ✓{bluffsSelected.size > 0 ? ` · ${bluffsSelected.size} bluff${bluffsSelected.size !== 1 ? 's' : ''}` : ''}{travellerSelected > 0 ? ` · ${travellerSelected} traveller${travellerSelected !== 1 ? 's' : ''}` : ''}
          </ThemedText>
        ) : (
          <ThemedText style={[styles.statusText, { color: colors.icon }]}>
            {totalSelected} / {totalRequired} selected
          </ThemedText>
        )}
        <View style={styles.btnGroup}>
          <Pressable
            style={({ pressed }) => [styles.shuffleBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={handleShuffle}
          >
            <ThemedText style={styles.shuffleBtnText}>Shuffle</ThemedText>
          </Pressable>
          <Pressable
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
          >
            <ThemedText style={styles.saveBtnText}>
              {saving ? 'Saving…' : 'Save Bag'}
            </ThemedText>
          </Pressable>
        </View>
      </View>

      {/* ── Composition chart modal ─────────────────────────────────── */}
      <Modal visible={chartVisible} transparent animationType="fade">
        <Pressable style={styles.chartOverlay} onPress={() => setChartVisible(false)}>
          <Pressable style={[styles.chartBox, { backgroundColor: colors.background }]}>
            <ThemedText style={[styles.compTitle, { color: colors.text }]}>Character Counts</ThemedText>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              <View style={[styles.chartRow, { borderBottomColor: borderColor }]}>
                <ThemedText style={[styles.chartHeaderCell, { color: colors.icon }]}>Players</ThemedText>
                <ThemedText style={[styles.chartHeaderCell, { color: TEAM_COLOR.townsfolk }]}>Town</ThemedText>
                <ThemedText style={[styles.chartHeaderCell, { color: TEAM_COLOR.outsider }]}>Out</ThemedText>
                <ThemedText style={[styles.chartHeaderCell, { color: TEAM_COLOR.minion }]}>Min</ThemedText>
                <ThemedText style={[styles.chartHeaderCell, { color: TEAM_COLOR.demon }]}>Dem</ThemedText>
              </View>
              {Array.from({ length: 11 }, (_, i) => i + 5).map((n) => {
                const row = getBaseComposition(n);
                const isCurrent = n === seatCount;
                return (
                  <View
                    key={n}
                    style={[
                      styles.chartRow,
                      { borderBottomColor: borderColor },
                      isCurrent && { backgroundColor: colorScheme === 'dark' ? '#1a2230' : '#f0f7fc' },
                    ]}
                  >
                    <ThemedText style={[styles.chartCell, { color: colors.text, fontWeight: isCurrent ? '800' : '600' }]}>
                      {n}
                    </ThemedText>
                    <ThemedText style={[styles.chartCell, { color: colors.text }]}>{row.townsfolk}</ThemedText>
                    <ThemedText style={[styles.chartCell, { color: colors.text }]}>{row.outsider}</ThemedText>
                    <ThemedText style={[styles.chartCell, { color: colors.text }]}>{row.minion}</ThemedText>
                    <ThemedText style={[styles.chartCell, { color: colors.text }]}>{row.demon}</ThemedText>
                  </View>
                );
              })}
            </ScrollView>
            <Pressable
              style={[styles.chartCloseBtn, { borderColor: colors.icon }]}
              onPress={() => setChartVisible(false)}
            >
              <ThemedText style={{ color: colors.text, fontWeight: '600' }}>Close</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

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

  listHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compTitle: { fontSize: 17, fontWeight: '700' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  chartBtnText: { fontSize: 12, fontWeight: '600' },
  compRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  compChip: { fontSize: 13, fontWeight: '600' },
  outsiderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  adjBtn: { fontSize: 18, fontWeight: '700', lineHeight: 22 },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderLeftWidth: 3,
  },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  sectionRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionCount: { fontSize: 11, fontWeight: '600' },

  charRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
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
  tokenImage: { width: 44, height: 44 },
  tokenPlaceholder: { width: 44, height: 44, borderRadius: 22 },
  tokenDimmed: { opacity: 0.35 },
  charInfo: { flex: 1 },
  charName: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  charAbility: { fontSize: 12, lineHeight: 16 },
  selectedMark: { fontSize: 18, fontWeight: '700', flexShrink: 0 },

  listContent: { paddingBottom: 8 },

  saveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statusText: { fontSize: 13, fontWeight: '600' },
  btnGroup: { flexDirection: 'row', gap: 8 },
  shuffleBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#0a7ea4',
  },
  shuffleBtnText: { color: '#0a7ea4', fontSize: 14, fontWeight: '700' },
  saveBtn: {
    backgroundColor: '#0a7ea4',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Composition chart modal
  chartOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  chartBox: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '80%',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  chartRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chartHeaderCell: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  chartCell: {
    flex: 1,
    fontSize: 14,
    textAlign: 'center',
  },
  chartCloseBtn: {
    alignSelf: 'stretch',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
});
