/**
 * Defines reminder-token automations that trigger when the Storyteller sends
 * character tokens to a player whose character is listed here.
 *
 * Each entry maps a character id → the reminders that should be offered after
 * sending.  `targetCharacterIndex` refers to the position in the array of
 * character tokens the ST included in the message (0 = first token, 1 = second
 * token, etc.).  The system finds the player who has that character assigned
 * and offers to place the reminder on them.
 */

export type ReminderSuggestion = {
  reminderText: string;        // text shown on the reminder token, e.g. "Poisoned"
  reminderCharacterId: string; // character whose token image is used, e.g. "poisoner"
  targetCharacterIndex: number; // which sent character token the reminder goes on
};

export type CharacterAutomation = {
  minSentCharacters: number;
  getSuggestions: (sentCharacterIds: string[]) => ReminderSuggestion[];
};

export const CHARACTER_AUTOMATIONS: Record<string, CharacterAutomation> = {
  // Minions that poison
  poisoner: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Poisoned', reminderCharacterId: 'poisoner', targetCharacterIndex: 0 },
    ],
  },
  pukka: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Poisoned', reminderCharacterId: 'pukka', targetCharacterIndex: 0 },
    ],
  },

  // Townsfolk that see two characters (one real, one wrong)
  washerwoman: {
    minSentCharacters: 2,
    getSuggestions: () => [
      { reminderText: 'Townsfolk', reminderCharacterId: 'washerwoman', targetCharacterIndex: 0 },
      { reminderText: 'Wrong',     reminderCharacterId: 'washerwoman', targetCharacterIndex: 1 },
    ],
  },
  librarian: {
    minSentCharacters: 2,
    getSuggestions: () => [
      { reminderText: 'Outsider', reminderCharacterId: 'librarian', targetCharacterIndex: 0 },
      { reminderText: 'Wrong',    reminderCharacterId: 'librarian', targetCharacterIndex: 1 },
    ],
  },
  investigator: {
    minSentCharacters: 2,
    getSuggestions: () => [
      { reminderText: 'Minion', reminderCharacterId: 'investigator', targetCharacterIndex: 0 },
      { reminderText: 'Wrong',  reminderCharacterId: 'investigator', targetCharacterIndex: 1 },
    ],
  },

  // Know-one townsfolk
  empath: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Know', reminderCharacterId: 'empath', targetCharacterIndex: 0 },
    ],
  },
  fortuneteller: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Know', reminderCharacterId: 'fortuneteller', targetCharacterIndex: 0 },
    ],
  },
  grandmother: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Grandchild', reminderCharacterId: 'grandmother', targetCharacterIndex: 0 },
    ],
  },
  sailor: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Drunk', reminderCharacterId: 'sailor', targetCharacterIndex: 0 },
    ],
  },
  widow: {
    minSentCharacters: 1,
    getSuggestions: () => [
      { reminderText: 'Poisoned', reminderCharacterId: 'widow', targetCharacterIndex: 0 },
    ],
  },
};
