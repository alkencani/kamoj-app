import { getAuthToken, migrateAppState, setAppState } from './api';

const stagedAppState = new Map<string, unknown>();
let appStateSyncEnabled = false;
let migrationCompleted = false;
let appStateActivation: Promise<Record<string, unknown>> | null = null;

const ignoredKeys = new Set([
  'kamoj_theme',
  'kamoj_token',
  'token',
  'kamoj_v3_admin_logged_in',
  'kamoj_v3_logged_out_gate',
]);

function isPersistableKey(key: string): boolean {
  return key.length > 0 && !ignoredKeys.has(key);
}

function reportSyncError(key: string, error: unknown): void {
  console.error(`Gagal menyimpan data aplikasi "${key}" ke backend.`, error);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kamoj:app-state-sync-error', { detail: { key } }));
  }
}

function parseStoredValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function readLegacyAppStateValue(key: string): { found: boolean; value?: unknown } {
  if (typeof window === 'undefined' || !isPersistableKey(key)) return { found: false };
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return { found: false };
    const value = parseStoredValue(raw);
    stagedAppState.set(key, value);
    return { found: true, value };
  } catch (error) {
    console.error(`Gagal membaca data legacy "${key}" dari browser.`, error);
    return { found: false };
  }
}

export function stageAppStateValue(key: string, value: unknown): void {
  if (!isPersistableKey(key) || value === undefined) return;
  if (migrationCompleted && !getAuthToken()) return;

  stagedAppState.set(key, value);
  if (appStateSyncEnabled && getAuthToken()) {
    void setAppState(key, value).catch((error) => reportSyncError(key, error));
  }
}

export function pauseAppStateSync(): void {
  appStateSyncEnabled = false;
  stagedAppState.clear();
}

async function performAppStateActivation(): Promise<Record<string, unknown>> {
  const activationToken = getAuthToken();
  if (!activationToken) return {};

  appStateSyncEnabled = false;
  const entries = new Map(stagedAppState);
  const legacyKeys: string[] = [];

  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key) continue;
      if (
        key.startsWith('kamoj_v3_') ||
        key === 'kamoj_admin_config' ||
        key === 'kamoj_token' ||
        key === 'kamoj_v3_driver_sim_completed_v1' ||
        key === 'kamoj_v3_driver_wallet_withdrawals_v1'
      ) {
        legacyKeys.push(key);
        if (isPersistableKey(key) && !entries.has(key)) {
          const raw = window.localStorage.getItem(key);
          if (raw !== null) entries.set(key, parseStoredValue(raw));
        }
      }
    }
  } catch (error) {
    console.error('Gagal mengumpulkan data legacy untuk migrasi akun.', error);
    throw error;
  }

  const migrationEntries = Object.fromEntries(
    [...entries].filter(([key, value]) => isPersistableKey(key) && value !== undefined)
  );
  const state = await migrateAppState(migrationEntries);
  if (getAuthToken() !== activationToken) return {};
  const updatedDuringMigration = [...stagedAppState].filter(
    ([key, value]) => JSON.stringify(value) !== JSON.stringify(entries.get(key))
  );

  for (const key of legacyKeys) window.localStorage.removeItem(key);
  stagedAppState.clear();
  for (const [key, value] of Object.entries(state)) stagedAppState.set(key, value);
  migrationCompleted = true;
  appStateSyncEnabled = true;

  for (const [key, value] of updatedDuringMigration) {
    stagedAppState.set(key, value);
    void setAppState(key, value).catch((error) => reportSyncError(key, error));
  }

  return state;
}

export function activateAppStateSync(): Promise<Record<string, unknown>> {
  if (appStateActivation) return appStateActivation;
  appStateActivation = performAppStateActivation().finally(() => {
    appStateActivation = null;
  });
  return appStateActivation;
}

export async function waitForAppStateReady(): Promise<Record<string, unknown>> {
  return appStateActivation || Object.fromEntries(stagedAppState);
}
