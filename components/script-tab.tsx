import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { CHARACTERS, type Character } from '@/constants/characters';
import {
  CUSTOM_ID_PREFIX,
  customToCharacter,
  type SessionCustomCharacter,
} from '@/constants/custom-characters';
import { TokenIcon } from '@/components/token-icon';
import { useDeviceId } from '@/hooks/use-device-id';

// ─── Constants ────────────────────────────────────────────────────────────────

const TEAM_ORDER = [
  'townsfolk', 'outsider', 'minion', 'demon', 'traveller', 'fabled', 'loric',
] as const;

const TEAM_LABEL: Record<string, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
  fabled: 'Fabled',
  loric: 'Loric',
  custom: 'My Custom Characters',
};

const TEAM_COLOR: Record<string, string> = {
  townsfolk: '#0a7ea4',
  outsider: '#6366F1',
  minion: '#F97316',
  demon: '#EF4444',
  traveller: '#10B981',
  fabled: '#F59E0B',
  loric: '#14B8A6',
  custom: '#8B5CF6',
};

const EDITIONS = [
  { key: 'tb',       label: 'Trouble Brewing' },
  { key: 'bmr',      label: 'Bad Moon Rising' },
  { key: 'snv',      label: 'Sects & Violets' },
  { key: 'carousel', label: 'Carousel' },
] as const;

type SectionData = { title: string; data: Character[] };

const SECTIONS: SectionData[] = TEAM_ORDER
  .map((team) => ({
    title: team,
    data: CHARACTERS.filter((c) => c.team === team).sort((a, b) => a.name.localeCompare(b.name)),
  }))
  .filter((s) => s.data.length > 0);

// ─── Props ────────────────────────────────────────────────────────────────────

type ScriptTabProps = {
  sessionId: Id<'sessions'>;
  currentScript: string[];
  currentScriptName?: string;
  currentScriptAuthor?: string;
  currentCustomCharacters?: SessionCustomCharacter[];
  colors: typeof Colors.light;
  colorScheme: 'light' | 'dark';
};

// ─── Component ────────────────────────────────────────────────────────────────

export function ScriptTab({
  sessionId,
  currentScript,
  currentScriptName,
  currentScriptAuthor,
  currentCustomCharacters,
  colors,
  colorScheme,
}: ScriptTabProps) {
  const deviceId = useDeviceId();
  const myCustoms = useQuery(
    api.customCharacters.listMine,
    deviceId ? { deviceId } : 'skip',
  );

  const [selected, setSelected] = useState<Set<string>>(() => new Set(currentScript));
  const [scriptName, setScriptName] = useState(currentScriptName ?? '');
  const [scriptAuthor, setScriptAuthor] = useState(currentScriptAuthor ?? '');
  const [importVisible, setImportVisible] = useState(false);
  const [importText, setImportText] = useState('');
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  function toggleSection(team: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(team)) next.delete(team);
      else next.add(team);
      return next;
    });
  }

  const setScript = useMutation(api.sessions.setScript);

  function toggleChar(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectEdition(editionKey: string) {
    const ids = CHARACTERS.filter((c) => c.edition === editionKey && c.team !== 'traveller').map((c) => c.id);
    setSelected(new Set(ids));
    const edition = EDITIONS.find((e) => e.key === editionKey);
    if (edition) setScriptName(edition.label);
    setScriptAuthor('');
  }

  function handleImport() {
    try {
      const raw = JSON.parse(importText);
      if (!Array.isArray(raw)) throw new Error('Expected array');
      let name = '';
      let author = '';
      const ids: string[] = [];
      for (const item of raw) {
        if (typeof item === 'string') {
          ids.push(item);
        } else if (item && typeof item === 'object') {
          if (item.id === '_meta') {
            name = item.name ?? '';
            author = item.author ?? '';
          } else if (item.id) {
            ids.push(item.id as string);
          }
        }
      }
      setSelected(new Set(ids));
      if (name) setScriptName(name);
      if (author) setScriptAuthor(author);
      setImportVisible(false);
      setImportText('');
    } catch {
      Alert.alert('Invalid JSON', 'Paste a valid Blood on the Clocktower script JSON array.');
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      // Definitions for any selected custom characters travel with the script
      // so other clients in the session can render them. Definitions already
      // on the session are kept for ids we don't own.
      const defsById = new Map<string, SessionCustomCharacter>();
      for (const c of currentCustomCharacters ?? []) defsById.set(c.id, c);
      for (const c of myCustoms ?? []) {
        defsById.set(CUSTOM_ID_PREFIX + c._id, {
          id: CUSTOM_ID_PREFIX + c._id,
          name: c.name,
          team: c.team,
          ability: c.ability,
          flavor: c.flavor,
          setup: c.setup,
          firstNightReminder: c.firstNightReminder,
          otherNightReminder: c.otherNightReminder,
          reminders: c.reminders,
          imageUrl: c.imageUrl,
        });
      }
      const customCharacters = Array.from(selected)
        .filter((id) => id.startsWith(CUSTOM_ID_PREFIX))
        .map((id) => defsById.get(id))
        .filter((c): c is SessionCustomCharacter => c !== undefined);

      await setScript({
        sessionId,
        script: Array.from(selected),
        scriptName: scriptName.trim() || undefined,
        scriptAuthor: scriptAuthor.trim() || undefined,
        customCharacters,
      });
    } finally {
      setSaving(false);
    }
  }

  const sectionBg = colorScheme === 'dark' ? '#1e2123' : '#ebebeb';
  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';

  const customSection: SectionData | null =
    myCustoms && myCustoms.length > 0
      ? {
          title: 'custom',
          data: myCustoms
            .map((c) => customToCharacter({ ...c, id: CUSTOM_ID_PREFIX + c._id }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        }
      : null;
  const allSections = customSection ? [customSection, ...SECTIONS] : SECTIONS;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SectionList
        sections={allSections.map((s) => ({ ...s, data: collapsed.has(s.title) ? [] : s.data }))}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        ListHeaderComponent={
          <View style={[styles.listHeader, { backgroundColor: colors.background, borderBottomColor: borderColor }]}>
            {/* Script meta */}
            <View style={styles.metaRow}>
              <TextInput
                style={[styles.metaInput, { color: colors.text, borderBottomColor: borderColor }]}
                placeholder="Script name…"
                placeholderTextColor={colors.icon}
                value={scriptName}
                onChangeText={setScriptName}
              />
              <TextInput
                style={[styles.metaInput, { color: colors.text, borderBottomColor: borderColor }]}
                placeholder="Author…"
                placeholderTextColor={colors.icon}
                value={scriptAuthor}
                onChangeText={setScriptAuthor}
              />
            </View>

            {/* Edition presets */}
            <View style={styles.editionGrid}>
              {EDITIONS.map((ed) => (
                <Pressable
                  key={ed.key}
                  style={({ pressed }) => [
                    styles.editionBtn,
                    { borderColor: colors.tint, opacity: pressed ? 0.65 : 1 },
                  ]}
                  onPress={() => selectEdition(ed.key)}
                >
                  <ThemedText style={[styles.editionLabel, { color: colors.tint }]} numberOfLines={1}>
                    {ed.label}
                  </ThemedText>
                </Pressable>
              ))}
              <Pressable
                style={({ pressed }) => [
                  styles.editionBtn,
                  { borderColor: colors.icon, opacity: pressed ? 0.65 : 1 },
                ]}
                onPress={() => setImportVisible(true)}
              >
                <ThemedText style={[styles.editionLabel, { color: colors.icon }]}>
                  Import JSON
                </ThemedText>
              </Pressable>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => {
          const fullData = allSections.find((s) => s.title === section.title)?.data ?? [];
          const count = fullData.filter((c) => selected.has(c.id)).length;
          const accent = TEAM_COLOR[section.title] ?? colors.tint;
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
                <ThemedText style={[styles.sectionCount, { color: colors.icon }]}>
                  {count} / {fullData.length}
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
          return (
            <Pressable
              style={({ pressed }) => [
                styles.charRow,
                {
                  backgroundColor: colors.background,
                  borderBottomColor: borderColor,
                  opacity: pressed ? 0.7 : 1,
                },
                isSelected && { backgroundColor: colorScheme === 'dark' ? '#1a2230' : '#f0f7fc' },
              ]}
              onPress={() => toggleChar(item.id)}
            >
              <TokenIcon characterId={item.id} character={item} size={44} dimmed={!isSelected} />
              <View style={styles.charInfo}>
                <ThemedText style={styles.charName}>{item.name}</ThemedText>
                <ThemedText
                  style={[styles.charAbility, { color: colors.icon }]}
                  numberOfLines={2}
                >
                  {item.ability}
                </ThemedText>
              </View>
              {isSelected && (
                <ThemedText style={[styles.selectedMark, { color: colors.tint }]}>✓</ThemedText>
              )}
            </Pressable>
          );
        }}
        contentContainerStyle={styles.listContent}
      />

      {/* Sticky save footer */}
      <View style={[styles.saveBar, { borderTopColor: borderColor, backgroundColor: colors.background }]}>
        <ThemedText style={[styles.selectedCount, { color: colors.icon }]}>
          {selected.size} character{selected.size !== 1 ? 's' : ''}
        </ThemedText>
        <Pressable
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={saving}
        >
          <ThemedText style={styles.saveBtnText}>
            {saving ? 'Saving…' : 'Save Script'}
          </ThemedText>
        </Pressable>
      </View>

      {/* Import JSON modal */}
      <Modal visible={importVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.background }]}>
            <ThemedText style={styles.modalTitle}>Paste Script JSON</ThemedText>
            <TextInput
              style={[
                styles.modalInput,
                { color: colors.text, borderColor: borderColor, backgroundColor: colorScheme === 'dark' ? '#1a1d1e' : '#f5f5f5' },
              ]}
              multiline
              placeholder={'[{"id":"_meta","name":"..."},"washerwoman",...]'}
              placeholderTextColor={colors.icon}
              value={importText}
              onChangeText={setImportText}
              autoCorrect={false}
              autoCapitalize="none"
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { borderColor: borderColor }]}
                onPress={() => { setImportVisible(false); setImportText(''); }}
              >
                <ThemedText style={{ color: colors.icon }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleImport}
              >
                <ThemedText style={styles.modalBtnPrimaryText}>Import</ThemedText>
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

  // List header
  listHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metaRow: { gap: 8 },
  metaInput: {
    fontSize: 14,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  editionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  editionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  editionLabel: { fontSize: 12, fontWeight: '600' },

  // Section header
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
  sectionCount: { fontSize: 11, fontWeight: '500' },

  // Character row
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
  tokenPlaceholder: { width: 44, height: 44, borderRadius: 22 },
  tokenDimmed: { opacity: 0.35 },
  charInfo: { flex: 1 },
  charName: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  charAbility: { fontSize: 12, lineHeight: 16 },
  selectedMark: { fontSize: 18, fontWeight: '700', flexShrink: 0 },

  listContent: { paddingBottom: 8 },

  // Save footer
  saveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  selectedCount: { fontSize: 13 },
  saveBtn: {
    backgroundColor: '#0a7ea4',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Import modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 16,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  modalInput: {
    height: 160,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 12,
    fontFamily: 'monospace',
    textAlignVertical: 'top',
  },
  modalButtons: { flexDirection: 'row', gap: 12 },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  modalBtnPrimaryText: { color: '#fff', fontWeight: '700' },
});
