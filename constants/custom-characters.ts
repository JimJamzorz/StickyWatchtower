import { CHARACTERS, CHARACTER_MAP, type Character, type CharacterTeam } from './characters';

// Custom characters live in the Convex customCharacters table; when a script
// uses them, their definitions are copied onto the session so every client can
// render them. Their ids are namespaced to never collide with builtin ids.
export const CUSTOM_ID_PREFIX = 'custom:';

export type CustomCharacterTeam = Extract<
  CharacterTeam,
  'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller'
>;

export type SessionCustomCharacter = {
  id: string;
  name: string;
  team: CustomCharacterTeam;
  ability: string;
  flavor?: string;
  setup?: boolean;
  firstNightReminder?: string;
  otherNightReminder?: string;
  reminders?: string[];
  imageUrl?: string;
};

export function customToCharacter(c: SessionCustomCharacter): Character {
  return {
    ...c,
    edition: 'custom',
    flavor: c.flavor ?? '',
    setup: c.setup ?? false,
  };
}

export function mergeCharacters(custom?: SessionCustomCharacter[] | null): {
  characters: Character[];
  characterMap: Map<string, Character>;
} {
  if (!custom || custom.length === 0) {
    return { characters: CHARACTERS, characterMap: CHARACTER_MAP };
  }
  const converted = custom.map(customToCharacter);
  const characterMap = new Map(CHARACTER_MAP);
  for (const c of converted) characterMap.set(c.id, c);
  return { characters: [...CHARACTERS, ...converted], characterMap };
}
