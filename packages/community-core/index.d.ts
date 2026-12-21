export type RunStatus =
  | 'SUCCESS'
  | 'ALREADY_DONE'
  | 'NEEDS_LOGIN'
  | 'NEEDS_HUMAN_VERIFICATION'
  | 'DEGRADED_WEBVIEW'
  | 'FAILED';

export type AccountChannel = 'official' | 'bilibili' | 'global';

export type AdapterMode = 'api-with-webview-fallback' | 'webview-only';

export interface RunStatusMap {
  readonly SUCCESS: 'SUCCESS';
  readonly ALREADY_DONE: 'ALREADY_DONE';
  readonly NEEDS_LOGIN: 'NEEDS_LOGIN';
  readonly NEEDS_HUMAN_VERIFICATION: 'NEEDS_HUMAN_VERIFICATION';
  readonly DEGRADED_WEBVIEW: 'DEGRADED_WEBVIEW';
  readonly FAILED: 'FAILED';
}

export interface AdapterModesMap {
  readonly API_WITH_WEBVIEW_FALLBACK: 'api-with-webview-fallback';
  readonly WEBVIEW_ONLY: 'webview-only';
}

export interface AccountProfile {
  accountId: string;
  adapterId: string;
  alias: string;
  channel: AccountChannel;
  enabledGames: string[];
  enableForumTasks: boolean;
  enableDailyNote: boolean;
  vaultKey: string;
  roles: unknown[];
  lastStatus: RunStatus | null;
  lastForumStatus?: RunStatus | null;
  authHint?: string | null;
  loginState?: 'pending' | 'verified' | 'unbound';
  humanVerifyUrl: string | null;
  lastRunAt: string | null;
  createdAt: string;
}

export interface AddAccountInput {
  adapterId: string;
  alias: string;
  channel?: AccountChannel;
  enabledGames?: string[];
  enableForumTasks?: boolean;
  enableDailyNote?: boolean;
}

export interface AccountPatch {
  alias?: string;
  channel?: AccountChannel;
  enabledGames?: string[];
  enableForumTasks?: boolean;
  enableDailyNote?: boolean;
  lastStatus?: RunStatus | null;
  lastForumStatus?: RunStatus | null;
  authHint?: string | null;
  loginState?: 'pending' | 'verified' | 'unbound';
  roles?: unknown[];
  humanVerifyUrl?: string | null;
  lastRunAt?: string | null;
}

export interface StaminaRule {
  readonly label: string;
  readonly max: number;
  readonly recoverySecPerPt: number;
}

export interface GameDailyNote {
  accountId: string;
  gameId: string;
  uid: string;
  nickname: string;
  stamina: {
    label: string;
    current: number;
    max: number;
    recoverySecPerPt: number;
    fullAtIso: string | null;
    reserve?: { label: string; current: number; max: number };
  };
  dailies: { label: string; current: number; max: number; claimed?: boolean };
  weeklyBosses?: { label: string; remaining: number; max: number };
  extras: Array<{ label: string; valueText: string; status?: 'ok' | 'warn' | 'done' }>;
  fetchedAt: string;
  source: 'api' | 'manual-fallback';
}

export interface ProjectedDailyNote extends GameDailyNote {
  projectedCurrent: number;
  gained: number;
  elapsedSec: number;
  remainingPts: number;
  remainingSecToFull: number;
  isFull: boolean;
  isNearCap: boolean;
  projectedAt: string;
}

export interface CreateManualDailyNoteInput {
  accountId: string;
  gameId: string;
  uid?: string;
  nickname?: string;
  current: number;
  max?: number;
  recoverySecPerPt?: number;
  label?: string;
  dailies?: { label: string; current: number; max: number; claimed?: boolean };
  weeklyBosses?: { label: string; remaining: number; max: number };
  extras?: Array<{ label: string; valueText: string; status?: 'ok' | 'warn' | 'done' }>;
  nowMs?: number;
}

export interface AdapterStepResult {
  status: RunStatus;
  stage?: string;
  authHint?: string;
  adapterId?: string;
  portalUrl?: string | null;
  humanVerifyUrl?: string | null;
  error?: string;
  errorCode?: string | null;
  skipped?: boolean;
  notes?: GameDailyNote[];
  [key: string]: unknown;
}

export interface AdapterRunContext {
  sleep?: (ms: number) => Promise<void>;
  localDate?: string;
}

export interface HostBridge {
  http?: {
    request: (req: string | { url: string; [key: string]: unknown }, ...rest: unknown[]) => Promise<unknown>;
  };
  interactiveWebView?: {
    openHumanVerify?: (payload: {
      accountId: string;
      adapterId: string;
      url: string | null;
    }) => Promise<{ completed: boolean }>;
  };
  [key: string]: unknown;
}

export interface CommunityAdapter {
  readonly id: string;
  readonly region: string;
  readonly nameZh: string;
  readonly supportedGames: readonly string[];
  readonly mode: AdapterMode;
  readonly allowedHosts: readonly string[];
  readonly loginUrl: string;
  readonly checkinPortalUrl: string;
  inspectAccount: (bridge: HostBridge, account: AccountProfile) => Promise<AdapterStepResult>;
  runGameCheckins: (
    bridge: HostBridge,
    account: AccountProfile,
    ctx?: AdapterRunContext,
  ) => Promise<AdapterStepResult>;
  runForumTasks: (
    bridge: HostBridge,
    account: AccountProfile,
    ctx?: AdapterRunContext,
  ) => Promise<AdapterStepResult>;
  fetchDailyNotes: (
    bridge: HostBridge,
    account: AccountProfile,
    ctx?: AdapterRunContext,
  ) => Promise<AdapterStepResult | GameDailyNote[]>;
}

export interface AdapterRegistry {
  get: (adapterId: string) => CommunityAdapter | null;
  has: (adapterId: string) => boolean;
  list: () => CommunityAdapter[];
  register: (adapter: Partial<CommunityAdapter> & { id: string }) => CommunityAdapter;
}

export interface AccountStoreState {
  version: number;
  accounts: AccountProfile[];
  dedupLedger: Record<string, Record<string, unknown>>;
  dailyNotes: GameDailyNote[];
}

export interface AccountStore {
  addAccount: (input: AddAccountInput) => AccountProfile;
  updateAccount: (accountId: string, patch: AccountPatch) => AccountProfile;
  removeAccount: (accountId: string) => boolean;
  clearAccountProgress: (accountId: string) => void;
  getAccount: (accountId: string) => AccountProfile | null;
  listAccounts: (adapterId?: string) => AccountProfile[];
  makeDedupKey: (localDate: string, adapterId: string, accountId: string, scope: string) => string;
  hasCompleted: (key: string) => boolean;
  markCompleted: (key: string, record?: Record<string, unknown>) => Record<string, unknown>;
  getDailyLog: (localDate: string) => Record<string, Record<string, unknown>>;
  saveDailyNote: (note: GameDailyNote) => GameDailyNote;
  listDailyNotes: (accountId?: string) => GameDailyNote[];
  exportState: () => AccountStoreState;
  exportSanitizedBackup: () => AccountStoreState;
}

export interface AccountRunResult {
  accountId: string;
  adapterId: string;
  channel: AccountChannel;
  localDate: string;
  status: RunStatus;
  portalUrl?: string | null;
  humanVerifyUrl?: string | null;
  error?: string;
  notesError?: string;
  gameCheckin: AdapterStepResult;
  forumTasks: AdapterStepResult | null;
  notes: GameDailyNote[];
}

export interface RunAllResult {
  localDate: string;
  accountResults: AccountRunResult[];
  summary: {
    totalAccounts: number;
    succeeded: number;
    alreadyDone: number;
    needsLogin: number;
    needsHumanVerify: number;
    degraded: number;
    failed: number;
  };
  shouldCelebrate: boolean;
}

export interface ResumeVerifyResult {
  completed: boolean;
  status: RunStatus;
  humanVerifyUrl?: string | null;
  accountResult: AccountRunResult | null;
}

export interface PetNotificationState {
  uncheckedCount: number;
  needsHumanVerifyCount: number;
  nearCapGames: ProjectedDailyNote[];
  shouldCelebrate: boolean;
}

export interface CommunityOrchestratorOptions {
  bridge?: HostBridge;
  registry?: AdapterRegistry;
  store?: AccountStore;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
  nearCapRatio?: number;
}

export interface CommunityRunOptions {
  includeForumTasks?: boolean;
  refreshNotes?: boolean;
}

export interface CommunityOrchestrator {
  confirmLogin: (accountId: string, options?: { fresh?: boolean }) => Promise<{ completed: boolean; message: string }>;
  runAccount: (accountId: string, opts?: CommunityRunOptions) => Promise<AccountRunResult>;
  runAll: (opts?: CommunityRunOptions) => Promise<RunAllResult>;
  resumeAfterHumanVerify: (
    accountId: string,
    opts?: CommunityRunOptions,
  ) => Promise<ResumeVerifyResult>;
  refreshDailyNotes: (accountId?: string) => Promise<ProjectedDailyNote[]>;
  getPetNotificationState: (nowMs?: number) => PetNotificationState;
}

export const RUN_STATUS: RunStatusMap;
export const CHANNELS: readonly AccountChannel[];
export const ADAPTER_MODES: AdapterModesMap;
export const DEFAULT_ADAPTERS: readonly CommunityAdapter[];
export const DEFAULT_STAMINA_RULES: Readonly<Record<string, StaminaRule>>;

export class HostNotAllowedError extends Error {
  code: 'HOST_NOT_ALLOWED';
  url: unknown;
  adapterId: string | null;
  constructor(message: string, opts?: { url?: unknown; adapterId?: string | null });
}

export function formatLocalDate(dateOrMs?: Date | number | string): string;
export function assertAllowedHost(
  adapter: Pick<CommunityAdapter, 'id' | 'allowedHosts'>,
  rawUrl: string,
): string;
export function sanitizeBackupPayload<T>(obj: T): T;
export function createAdapterRegistry(
  overrides?:
    | Record<string, Partial<CommunityAdapter>>
    | Map<string, Partial<CommunityAdapter>>
    | Array<Partial<CommunityAdapter> & { id: string }>,
): AdapterRegistry;
export function createAccountStore(
  initialState?: Partial<AccountStoreState> | null,
  options?: { idGenerator?: () => string; clock?: () => number },
): AccountStore;
export function createManualDailyNote(input: CreateManualDailyNoteInput): GameDailyNote;
export function projectDailyNote(
  note: GameDailyNote,
  nowMs?: number,
  options?: { nearCapRatio?: number },
): ProjectedDailyNote;
export function createCommunityOrchestrator(
  options?: CommunityOrchestratorOptions,
): CommunityOrchestrator;
