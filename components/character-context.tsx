import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { CHARACTERS, CHARACTER_MAP, type Character } from '@/constants/characters';
import { mergeCharacters, type SessionCustomCharacter } from '@/constants/custom-characters';

type CharacterSet = {
  characters: Character[];
  characterMap: Map<string, Character>;
};

const CharacterContext = createContext<CharacterSet>({
  characters: CHARACTERS,
  characterMap: CHARACTER_MAP,
});

// Makes the session's custom characters visible to every character lookup
// below it (TokenIcon, tabs, pickers). Outside a provider, lookups fall back
// to the builtin set.
export function CharacterProvider({
  custom,
  children,
}: {
  custom?: SessionCustomCharacter[] | null;
  children: ReactNode;
}) {
  const value = useMemo(() => mergeCharacters(custom), [custom]);
  return <CharacterContext.Provider value={value}>{children}</CharacterContext.Provider>;
}

export function useCharacters(): CharacterSet {
  return useContext(CharacterContext);
}
