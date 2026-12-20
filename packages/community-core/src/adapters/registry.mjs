import { ADAPTER_MODES, RUN_STATUS } from '../types.mjs';
import { createKurobbsAdapter } from './kurobbs.mjs';
import { createMiyousheAdapter } from './miyoushe.mjs';

const DEFAULT_ADAPTER_IMPLS = Object.freeze({
  miyoushe: createMiyousheAdapter(),
  kurobbs: createKurobbsAdapter(),
});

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
  const baseImpl = DEFAULT_ADAPTER_IMPLS[meta.id] ?? null;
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
    ...(baseImpl ?? {}),
    ...(override ?? {}),
    allowedHosts,
    supportedGames,
    inspectAccount:
      override?.inspectAccount ?? baseImpl?.inspectAccount ?? defaults.inspectAccount,
    runGameCheckins:
      override?.runGameCheckins ?? baseImpl?.runGameCheckins ?? defaults.runGameCheckins,
    runForumTasks:
      override?.runForumTasks ?? baseImpl?.runForumTasks ?? defaults.runForumTasks,
    fetchDailyNotes:
      override?.fetchDailyNotes ?? baseImpl?.fetchDailyNotes ?? defaults.fetchDailyNotes,
  };
  return Object.freeze(built);
}

const DEFAULT_ADAPTER_SPECS = Object.freeze([
  Object.freeze({
    id: 'miyoushe',
    region: 'cn',
    nameZh: '米游社',
    supportedGames: Object.freeze(['genshin', 'hsr']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: Object.freeze([
      'api-takumi.mihoyo.com',
      'api-takumi-record.mihoyo.com',
      'bbs-api.miyoushe.com',
      'passport-api.mihoyo.com',
      'act.mihoyo.com',
      'www.miyoushe.com',
    ]),
    loginUrl: 'https://www.miyoushe.com/',
    checkinPortalUrl: 'https://act.mihoyo.com/bbs/event/signin/hk4e/index.html',
  }),
  Object.freeze({
    id: 'kurobbs',
    region: 'cn',
    nameZh: '库街区',
    supportedGames: Object.freeze(['wuwa']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: Object.freeze(['api.kurobbs.com', 'www.kurobbs.com']),
    loginUrl: 'https://www.kurobbs.com/',
    checkinPortalUrl: 'https://www.kurobbs.com/mc/home/9',
  }),
  Object.freeze({
    id: 'skland',
    region: 'cn',
    nameZh: '森空岛',
    supportedGames: Object.freeze(['arknights', 'endfield']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: Object.freeze([
      'zonai.skland.com',
      'as.hypergryph.com',
      'www.skland.com',
    ]),
    loginUrl: 'https://www.skland.com/',
    checkinPortalUrl: 'https://www.skland.com/',
  }),
  Object.freeze({
    id: 'nte',
    region: 'cn',
    nameZh: '异环社区 (塔吉多)',
    supportedGames: Object.freeze(['nte']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: Object.freeze([
      'nte.wanmei.com',
      'www.taptap.cn',
      'bbs.wanmei.com',
    ]),
    loginUrl: 'https://nte.wanmei.com/',
    checkinPortalUrl: 'https://nte.wanmei.com/',
  }),
  Object.freeze({
    id: 'silver-palace',
    region: 'cn',
    nameZh: '白银之城社区',
    supportedGames: Object.freeze(['silver-palace']),
    mode: ADAPTER_MODES.WEBVIEW_ONLY,
    allowedHosts: Object.freeze([
      'www.silverpalace.cn',
      'silverpalace.cn',
      'www.taptap.cn',
    ]),
    loginUrl: 'https://www.silverpalace.cn/',
    checkinPortalUrl: 'https://www.silverpalace.cn/',
  }),
]);

export const DEFAULT_ADAPTERS = Object.freeze(
  DEFAULT_ADAPTER_SPECS.map((spec) => buildAdapter(spec)),
);

export function createAdapterRegistry(overrides = {}) {
  const map = new Map();
  for (const spec of DEFAULT_ADAPTER_SPECS) {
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
