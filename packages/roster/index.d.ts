export type GameId =
  | 'wuwa'
  | 'genshin'
  | 'hsr'
  | 'arknights'
  | 'endfield'
  | 'silver-palace'
  | 'nte'
  | 'anime';

export type CharacterBatch =
  | 'migrated'
  | 'desktop-reset'
  | 'new-cross-game'
  | 'batch2-wuwa'
  | 'batch3-wuwa-genshin';

export type AvatarPresetId =
  | 'veil-drape'
  | 'short-no-locks'
  | 'spiral-locks'
  | 'tall-ponytail'
  | 'tall-bun'
  | 'hat-crown'
  | 'twin-tails'
  | 'beast-ears';

export type PortraitCalibration = readonly [
  yaw: number,
  up: number,
  down: number,
  depth: number,
  spacing: number,
  lift: number,
  zoom: number,
];

export interface GameSpec {
  readonly id: GameId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly accentColor: string;
  readonly communityAdapterId: string | null;
}

export interface CharacterPalette {
  readonly skin: string;
  readonly hairPrimary: string;
  readonly hairSecondary: string;
  readonly hairShadow: string;
  readonly eyes: string;
  readonly extra: string;
}

export interface ExpectedLayers {
  readonly required: readonly string[];
  readonly mustHaveExtras: readonly string[];
  readonly optional: readonly string[];
}

export interface CharacterSpec {
  readonly id: string;
  readonly gameId: GameId;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly tags: readonly string[];
  readonly greet: string;
  readonly packRelPath: string;
  readonly batch: CharacterBatch;
  readonly sourceImagePath?: string;
  readonly preset: AvatarPresetId;
  readonly backdrop: string;
  readonly palette: CharacterPalette;
  readonly expectedLayers: ExpectedLayers;
  readonly rigOverrides: Readonly<Record<string, unknown>>;
  readonly portrait?: PortraitCalibration;
  readonly wikiQueries?: Readonly<Record<string, readonly string[]>>;
  readonly promptDescriptor: string;
}

export interface CharacterFilter {
  gameId?: GameId | 'all' | string;
  batch?: CharacterBatch;
}

export interface RosterValidationResult {
  valid: true;
  count: number;
}

export const GAME_IDS: readonly GameId[];
export const GAMES: Readonly<Record<GameId, GameSpec>>;
export const CHARACTER_IDS: readonly string[];
export const CHARACTERS: Readonly<Record<string, CharacterSpec>>;
export const CHARACTER_LIST: readonly CharacterSpec[];

export function listGames(): GameSpec[];
export function listCharacters(filter?: CharacterFilter): CharacterSpec[];
export function filterCharactersByGame(gameId?: GameId | 'all' | string): CharacterSpec[];
export function getCharacter(id: string): CharacterSpec;
export function resolvePackPath(repoRoot: string, id: string): string;
export function validateRoster(
  characters?: readonly CharacterSpec[],
  games?: Readonly<Record<string, GameSpec>>,
): RosterValidationResult;
