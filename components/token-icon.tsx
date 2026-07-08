import { Image, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useCharacters } from '@/components/character-context';
import { TEAM_COLORS, type Character } from '@/constants/characters';
import TOKEN_IMAGES from '@/constants/token-images';

type Props = {
  characterId: string;
  size: number;
  // Needed for characters outside the builtin set (customs) so the generated
  // token knows the name and team color
  character?: Character | null;
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Renders the bundled token art when it exists, then custom uploaded artwork
// (character.imageUrl), otherwise a generated team-colored token with the
// character's initials.
export function TokenIcon({ characterId, size, character, dimmed, style }: Props) {
  const { characterMap } = useCharacters();
  const image = TOKEN_IMAGES[characterId];
  const round = { width: size, height: size, borderRadius: size / 2 };

  const char = character ?? characterMap.get(characterId);
  const source = image ?? (char?.imageUrl ? { uri: char.imageUrl } : null);

  if (source) {
    return (
      <View style={[round, { overflow: 'hidden' }, dimmed && { opacity: 0.35 }, style]}>
        <Image source={source} style={round} />
      </View>
    );
  }

  const color = char ? TEAM_COLORS[char.team] : '#888888';
  const initials = (char?.name ?? characterId)
    .replace(/^custom:/, '')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View
      style={[
        round,
        {
          backgroundColor: color + '26',
          borderWidth: Math.max(1.5, size * 0.035),
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        },
        dimmed && { opacity: 0.35 },
        style,
      ]}
    >
      <Text style={{ color, fontWeight: '800', fontSize: size * 0.34 }}>{initials}</Text>
    </View>
  );
}
