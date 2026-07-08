import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { TokenIcon } from '@/components/token-icon';
import { TEAM_COLORS } from '@/constants/characters';
import { customToCharacter, type CustomCharacterTeam } from '@/constants/custom-characters';
import { Colors } from '@/constants/theme';
import { api } from '@/convex/_generated/api';
import type { Doc, Id } from '@/convex/_generated/dataModel';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useDeviceId } from '@/hooks/use-device-id';

const TEAMS: { key: CustomCharacterTeam; label: string }[] = [
  { key: 'townsfolk', label: 'Townsfolk' },
  { key: 'outsider', label: 'Outsider' },
  { key: 'minion', label: 'Minion' },
  { key: 'demon', label: 'Demon' },
  { key: 'traveller', label: 'Traveller' },
];

// listMine rows are table docs plus the resolved storage URL for the token art
type CustomCharacterRow = Doc<'customCharacters'> & { imageUrl?: string };

type FormState = {
  name: string;
  team: CustomCharacterTeam;
  ability: string;
  flavor: string;
  setup: boolean;
  firstNightReminder: string;
  otherNightReminder: string;
  reminders: string;
  // Local picker uri for a new image, or the stored imageUrl when editing
  imageUri: string | null;
};

const EMPTY_FORM: FormState = {
  name: '',
  team: 'townsfolk',
  ability: '',
  flavor: '',
  setup: false,
  firstNightReminder: '',
  otherNightReminder: '',
  reminders: '',
  imageUri: null,
};

// Tokens render at 24-120px, so 256px covers 2x displays without uploading
// multi-megabyte camera photos.
const MAX_IMAGE_SIZE = 256;

export default function CustomCharactersScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const deviceId = useDeviceId();

  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState<Id<'customCharacters'> | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<'customCharacters'> | null>(null);
  // A newly picked image awaiting upload; existing id is kept unless replaced/removed
  const [pickedAsset, setPickedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [existingImageStorageId, setExistingImageStorageId] = useState<Id<'_storage'> | null>(null);

  const characters = useQuery(
    api.customCharacters.listMine,
    deviceId ? { deviceId } : 'skip',
  );

  const createCharacter = useMutation(api.customCharacters.create);
  const updateCharacter = useMutation(api.customCharacters.update);
  const removeCharacter = useMutation(api.customCharacters.remove);
  const generateUploadUrl = useMutation(api.customCharacters.generateUploadUrl);

  const borderColor = colorScheme === 'dark' ? '#2a2d30' : '#e0e0e0';
  const inputStyle = [
    styles.input,
    {
      color: colors.text,
      borderColor: colors.icon,
      backgroundColor: colorScheme === 'dark' ? '#1f2224' : '#f5f5f5',
    },
  ];

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPickedAsset(null);
    setExistingImageStorageId(null);
    setAdvancedOpen(false);
    setError(null);
    setFormVisible(true);
  }

  function openEdit(c: CustomCharacterRow) {
    setEditingId(c._id);
    setForm({
      name: c.name,
      team: c.team,
      ability: c.ability,
      flavor: c.flavor ?? '',
      setup: c.setup ?? false,
      firstNightReminder: c.firstNightReminder ?? '',
      otherNightReminder: c.otherNightReminder ?? '',
      reminders: (c.reminders ?? []).join(', '),
      imageUri: c.imageUrl ?? null,
    });
    setPickedAsset(null);
    setExistingImageStorageId(c.imageStorageId ?? null);
    setAdvancedOpen(
      !!(c.flavor || c.setup || c.firstNightReminder || c.otherNightReminder || c.reminders?.length),
    );
    setError(null);
    setFormVisible(true);
  }

  async function pickImage() {
    if (Platform.OS !== 'web') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Photo library access is needed to pick a token image.');
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setPickedAsset(asset);
    setForm((f) => ({ ...f, imageUri: asset.uri }));
    setError(null);
  }

  function clearImage() {
    setPickedAsset(null);
    setExistingImageStorageId(null);
    setForm((f) => ({ ...f, imageUri: null }));
  }

  // Downscale, compress, and upload the picked image; returns its storage id
  async function uploadTokenImage(asset: ImagePicker.ImagePickerAsset): Promise<Id<'_storage'>> {
    const context = ImageManipulator.manipulate(asset.uri);
    if (asset.width > MAX_IMAGE_SIZE || asset.height > MAX_IMAGE_SIZE) {
      context.resize(
        asset.width >= asset.height ? { width: MAX_IMAGE_SIZE } : { height: MAX_IMAGE_SIZE },
      );
    }
    const rendered = await context.renderAsync();
    // PNG keeps transparency; everything else is recompressed as JPEG
    const isPng = asset.mimeType === 'image/png';
    const saved = await rendered.saveAsync(
      isPng ? { format: SaveFormat.PNG } : { format: SaveFormat.JPEG, compress: 0.8 },
    );
    const blob = await (await fetch(saved.uri)).blob();
    const uploadUrl = await generateUploadUrl({});
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': isPng ? 'image/png' : 'image/jpeg' },
      body: blob,
    });
    if (!res.ok) throw new Error('Image upload failed');
    const { storageId } = await res.json();
    return storageId as Id<'_storage'>;
  }

  async function handleSave() {
    if (!deviceId) return;
    if (!form.name.trim()) {
      setError('Give the character a name.');
      return;
    }
    if (!form.ability.trim()) {
      setError('Describe the ability.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const imageStorageId = pickedAsset
        ? await uploadTokenImage(pickedAsset)
        : (existingImageStorageId ?? undefined);
      const reminders = form.reminders
        .split(',')
        .map((r) => r.trim())
        .filter((r) => r.length > 0);
      const fields = {
        deviceId,
        name: form.name.trim(),
        team: form.team,
        ability: form.ability.trim(),
        flavor: form.flavor.trim() || undefined,
        setup: form.setup || undefined,
        firstNightReminder: form.firstNightReminder.trim() || undefined,
        otherNightReminder: form.otherNightReminder.trim() || undefined,
        reminders: reminders.length > 0 ? reminders : undefined,
        imageStorageId,
      };
      if (editingId) {
        await updateCharacter({ characterId: editingId, ...fields });
      } else {
        await createCharacter(fields);
      }
      setFormVisible(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(characterId: Id<'customCharacters'>) {
    if (!deviceId) return;
    await removeCharacter({ characterId, deviceId });
    setConfirmDeleteId(null);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: borderColor }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.tint} />
        </Pressable>
        <ThemedText style={styles.headerTitle}>Custom Characters</ThemedText>
        <Pressable onPress={openCreate} hitSlop={12} style={styles.headerBtn}>
          <Ionicons name="add" size={26} color={colors.tint} />
        </Pressable>
      </View>

      {/* List */}
      <FlatList
        data={characters ?? []}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
              {characters === undefined
                ? 'Loading…'
                : 'No custom characters yet.\nTap + to create your first one.'}
            </ThemedText>
          </View>
        }
        renderItem={({ item }) => {
          const accent = TEAM_COLORS[item.team];
          const confirming = confirmDeleteId === item._id;
          return (
            <Pressable
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: borderColor, opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={() => openEdit(item)}
            >
              <TokenIcon
                characterId={`custom:${item._id}`}
                character={customToCharacter({ ...item, id: `custom:${item._id}` })}
                size={44}
              />
              <View style={styles.rowInfo}>
                <View style={styles.rowTitle}>
                  <ThemedText style={styles.charName}>{item.name}</ThemedText>
                  <ThemedText style={[styles.teamChip, { color: accent }]}>
                    {TEAMS.find((t) => t.key === item.team)?.label}
                  </ThemedText>
                </View>
                <ThemedText style={[styles.ability, { color: colors.icon }]} numberOfLines={2}>
                  {item.ability}
                </ThemedText>
              </View>
              {confirming ? (
                <Pressable
                  onPress={() => handleDelete(item._id)}
                  hitSlop={8}
                  style={styles.deleteConfirm}
                >
                  <ThemedText style={styles.deleteConfirmText}>Delete?</ThemedText>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setConfirmDeleteId(item._id)}
                  hitSlop={8}
                  style={styles.headerBtn}
                >
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </Pressable>
              )}
            </Pressable>
          );
        }}
      />

      {/* Create / edit form */}
      <Modal visible={formVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.background, borderColor }]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ThemedText style={styles.modalTitle}>
                {editingId ? 'Edit Character' : 'New Character'}
              </ThemedText>

              <ThemedText type="defaultSemiBold" style={styles.label}>Token image</ThemedText>
              <View style={styles.imageRow}>
                {form.imageUri ? (
                  <Image source={{ uri: form.imageUri }} style={styles.imagePreview} />
                ) : (
                  <TokenIcon
                    characterId="custom:preview"
                    character={customToCharacter({
                      id: 'custom:preview',
                      name: form.name || '?',
                      team: form.team,
                      ability: '',
                    })}
                    size={56}
                  />
                )}
                <Pressable
                  style={[styles.imageBtn, { borderColor: colors.tint }]}
                  onPress={pickImage}
                >
                  <ThemedText style={[styles.imageBtnText, { color: colors.tint }]}>
                    {form.imageUri ? 'Change' : 'Choose image'}
                  </ThemedText>
                </Pressable>
                {form.imageUri && (
                  <Pressable
                    style={[styles.imageBtn, { borderColor: colors.icon }]}
                    onPress={clearImage}
                  >
                    <ThemedText style={[styles.imageBtnText, { color: colors.icon }]}>
                      Remove
                    </ThemedText>
                  </Pressable>
                )}
              </View>

              <ThemedText type="defaultSemiBold" style={styles.label}>Name</ThemedText>
              <TextInput
                style={inputStyle}
                placeholder="e.g. Lamplighter"
                placeholderTextColor={colors.icon}
                value={form.name}
                onChangeText={(name) => setForm((f) => ({ ...f, name }))}
              />

              <ThemedText type="defaultSemiBold" style={styles.label}>Team</ThemedText>
              <View style={styles.teamRow}>
                {TEAMS.map((t) => {
                  const active = form.team === t.key;
                  const accent = TEAM_COLORS[t.key];
                  return (
                    <Pressable
                      key={t.key}
                      style={[
                        styles.teamBtn,
                        { borderColor: accent },
                        active && { backgroundColor: accent },
                      ]}
                      onPress={() => setForm((f) => ({ ...f, team: t.key }))}
                    >
                      <ThemedText
                        style={[styles.teamBtnText, { color: active ? '#fff' : accent }]}
                      >
                        {t.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>

              <ThemedText type="defaultSemiBold" style={styles.label}>Ability</ThemedText>
              <TextInput
                style={[inputStyle, styles.multiline]}
                placeholder="What does this character do?"
                placeholderTextColor={colors.icon}
                value={form.ability}
                onChangeText={(ability) => setForm((f) => ({ ...f, ability }))}
                multiline
              />

              {/* Advanced fields */}
              <Pressable style={styles.advancedToggle} onPress={() => setAdvancedOpen((o) => !o)}>
                <Ionicons
                  name={advancedOpen ? 'chevron-down' : 'chevron-forward'}
                  size={16}
                  color={colors.icon}
                />
                <ThemedText style={[styles.advancedLabel, { color: colors.icon }]}>
                  Advanced
                </ThemedText>
              </Pressable>

              {advancedOpen && (
                <View>
                  <ThemedText type="defaultSemiBold" style={styles.label}>Flavor text</ThemedText>
                  <TextInput
                    style={[inputStyle, styles.multiline]}
                    placeholder="Optional flavor quote"
                    placeholderTextColor={colors.icon}
                    value={form.flavor}
                    onChangeText={(flavor) => setForm((f) => ({ ...f, flavor }))}
                    multiline
                  />

                  <View style={styles.switchRow}>
                    <ThemedText type="defaultSemiBold">Affects setup</ThemedText>
                    <Switch
                      value={form.setup}
                      onValueChange={(setup) => setForm((f) => ({ ...f, setup }))}
                    />
                  </View>

                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    First night reminder
                  </ThemedText>
                  <TextInput
                    style={inputStyle}
                    placeholder="Storyteller reminder for the first night"
                    placeholderTextColor={colors.icon}
                    value={form.firstNightReminder}
                    onChangeText={(firstNightReminder) =>
                      setForm((f) => ({ ...f, firstNightReminder }))
                    }
                  />

                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Other nights reminder
                  </ThemedText>
                  <TextInput
                    style={inputStyle}
                    placeholder="Storyteller reminder for other nights"
                    placeholderTextColor={colors.icon}
                    value={form.otherNightReminder}
                    onChangeText={(otherNightReminder) =>
                      setForm((f) => ({ ...f, otherNightReminder }))
                    }
                  />

                  <ThemedText type="defaultSemiBold" style={styles.label}>
                    Reminder tokens
                  </ThemedText>
                  <TextInput
                    style={inputStyle}
                    placeholder="Comma-separated, e.g. Poisoned, Dead"
                    placeholderTextColor={colors.icon}
                    value={form.reminders}
                    onChangeText={(reminders) => setForm((f) => ({ ...f, reminders }))}
                  />
                </View>
              )}

              {error && <ThemedText style={styles.errorText}>{error}</ThemedText>}

              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalBtn, { borderColor: colors.icon }]}
                  onPress={() => setFormVisible(false)}
                >
                  <ThemedText style={{ color: colors.icon, fontWeight: '700' }}>Cancel</ThemedText>
                </Pressable>
                <Pressable
                  style={[styles.modalBtn, styles.saveBtn, saving && { opacity: 0.5 }]}
                  onPress={handleSave}
                  disabled={saving || !deviceId}
                >
                  <ThemedText style={{ color: '#fff', fontWeight: '700' }}>
                    {saving ? 'Saving…' : 'Save'}
                  </ThemedText>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '700' },

  listContent: { paddingBottom: 24, flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 14, textAlign: 'center', lineHeight: 22 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowInfo: { flex: 1 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  charName: { fontSize: 15, fontWeight: '700' },
  teamChip: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  ability: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  deleteConfirm: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteConfirmText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  modalWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    maxHeight: '88%',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 14, textAlign: 'center' },
  label: { marginTop: 12, marginBottom: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  imagePreview: { width: 56, height: 56, borderRadius: 28 },
  imageBtn: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  imageBtnText: { fontSize: 13, fontWeight: '700' },
  teamRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  teamBtn: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  teamBtnText: { fontSize: 13, fontWeight: '700' },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 16,
    paddingVertical: 4,
  },
  advancedLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  errorText: { color: '#EF4444', marginTop: 12, fontSize: 13, fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: { backgroundColor: '#0a7ea4', borderColor: '#0a7ea4' },
});
