import { RUN_STATUS } from '../types.mjs';
import { createKurobbsAdapter } from './kurobbs.mjs';
import { createMiyousheAdapter } from './miyoushe.mjs';
import { createNteAdapter } from './nte.mjs';
import { createSklandAdapter } from './skland.mjs';

// The factories also use their login URLs internally. Keep one source of
// defaults for direct calls, the registry and both packaged clients.
export const DEFAULT_ADAPTERS = Object.freeze([
  createMiyousheAdapter(),
  createKurobbsAdapter(),
  createSklandAdapter(),
  createNteAdapter(),
]);

function createFallbackMethods(meta) {
  const degrade = (extra = {}) => ({
    status: RUN_STATUS.DEGRADED_WEBVIEW,
    adapterId: meta.id,
    portalUrl: meta.checkinPortalUrl,
    ...extra,
  });

  return {
    async inspectAccount() {
      return degrade();
    },
    async runGameCheckins() {
      return degrade();
    },
    async runForumTasks() {
      return degrade();
    },
    async fetchDailyNotes() {
      return degrade({ notes: [] });
    },
  };
}

function buildAdapter(meta, override = null) {
  const defaults = createFallbackMethods(meta);
  const allowedHosts = Object.freeze(
    Array.isArray(override?.allowedHosts)
      ? [...override.allowedHosts]
      : [...meta.allowedHosts],
  );
  const supportedGames = Object.freeze(
    Array.isArray(override?.supportedGames)
      ? [...override.supportedGames]
      : [...meta.supportedGames],
  );

  const built = {
    ...meta,
    ...(override ?? {}),
    allowedHosts,
    supportedGames,
    inspectAccount:
      override?.inspectAccount ?? meta.inspectAccount ?? defaults.inspectAccount,
    runGameCheckins:
      override?.runGameCheckins ?? meta.runGameCheckins ?? defaults.runGameCheckins,
    runForumTasks:
      override?.runForumTasks ?? meta.runForumTasks ?? defaults.runForumTasks,
    fetchDailyNotes:
      override?.fetchDailyNotes ?? meta.fetchDailyNotes ?? defaults.fetchDailyNotes,
  };
  return Object.freeze(built);
}

export function createAdapterRegistry(overrides = {}) {
  const map = new Map();
  for (const spec of DEFAULT_ADAPTERS) {
    const override =
      overrides instanceof Map
        ? overrides.get(spec.id)
        : Array.isArray(overrides)
          ? overrides.find((item) => item?.id === spec.id)
          : overrides?.[spec.id];
    map.set(spec.id, buildAdapter(spec, override ?? null));
  }

  // Register any additional custom adapters provided in overrides.
  if (overrides instanceof Map) {
    for (const [id, custom] of overrides.entries()) {
      if (!map.has(id) && custom) {
        map.set(id, buildAdapter({ id, allowedHosts: [], supportedGames: [] }, custom));
      }
    }
  } else if (Array.isArray(overrides)) {
    for (const custom of overrides) {
      if (custom?.id && !map.has(custom.id)) {
        map.set(
          custom.id,
          buildAdapter({ id: custom.id, allowedHosts: [], supportedGames: [] }, custom),
        );
      }
    }
  } else if (overrides && typeof overrides === 'object') {
    for (const [id, custom] of Object.entries(overrides)) {
      if (!map.has(id) && custom) {
        map.set(id, buildAdapter({ id, allowedHosts: [], supportedGames: [] }, custom));
      }
    }
  }

  return {
    get(adapterId) {
      return map.get(adapterId) ?? null;
    },
    has(adapterId) {
      return map.has(adapterId);
    },
    list() {
      return [...map.values()];
    },
    register(adapter) {
      if (!adapter?.id || typeof adapter.id !== 'string') {
        throw new TypeError('Adapter must have a non-empty string id');
      }
      const existing = map.get(adapter.id);
      const base = existing ?? { id: adapter.id, allowedHosts: [], supportedGames: [] };
      const built = buildAdapter(base, adapter);
      map.set(adapter.id, built);
      return built;
    },
  };
}

export const ADAPTER_REGISTRY = createAdapterRegistry();
