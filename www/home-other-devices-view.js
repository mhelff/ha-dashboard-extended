/**
 * View-Strategy „Andere Geräte“ – custom:dashboard-extended-other-devices
 * Zeigt primäre Entitäten von Geräten, die keinem Bereich zugeordnet sind, gruppiert nach Gerät.
 * (nach src/panels/lovelace/strategies/home/home-other-devices-view-strategy.ts, HA dev)
 *
 * Ausgeblendet:
 *   - Entitäten mit entity_category oder hidden
 *   - Entitäten ohne Zustandsobjekt
 *   - Entitäten die bereits einem Bereich zugehören (direkt oder über Gerät)
 *   - Entitäten ohne Gerätezuordnung
 *   - Domains/Plattformen, die nie in „Andere Geräte“ erscheinen sollen
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));
const { StrategyBase, localize, computeDomain, entityAreaId, primaryEntities, applyCardTypes, VIEW_PATHS } =
  await load("strategy-helpers.js");

/** Domains, die in „Andere Geräte“ grundsätzlich nicht erscheinen. */
const HIDDEN_DOMAINS = new Set([
  "ai_task", "automation", "configurator", "device_tracker", "event",
  "geo_location", "notify", "persistent_notification", "script",
  "sun", "tag", "todo", "zone", "conversation", "intent_script", "wake_word",
]);

/** Plattformen, die in „Andere Geräte“ nicht erscheinen. */
const HIDDEN_PLATFORMS = new Set([
  "automation", "script", "hassio", "backup", "mobile_app", "zone", "person",
]);

export const OTHER_DEVICES_VIEW_PATH = VIEW_PATHS.otherDevices;

/**
 * Alle primären Entitäten, die einem Gerät ohne Bereichszuweisung gehören.
 * Entspricht OTHER_DEVICES_FILTERS (other-devices-filters.ts) + Gerätebindung.
 */
export function findOtherDeviceEntities(hass) {
  const result = [];
  for (const entry of primaryEntities(hass)) {
    const { entity_id: id, device_id, platform } = entry;
    if (!device_id) continue;                 // muss zu einem Gerät gehören
    if (entityAreaId(hass, id)) continue;     // darf keinem Bereich zugeordnet sein
    if (!hass.states[id]) continue;           // braucht Zustandsobjekt
    const domain = computeDomain(id);
    if (HIDDEN_DOMAINS.has(domain)) continue;
    if (HIDDEN_PLATFORMS.has(platform)) continue;
    result.push(id);
  }
  return result;
}

export class HomeOtherDevicesViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const isAdmin = hass.user?.is_admin ?? false;
    const otherEntities = findOtherDeviceEntities(hass);

    // Nach Gerät gruppieren
    const byDevice = new Map();
    for (const id of otherEntities) {
      const deviceId = hass.entities?.[id]?.device_id;
      if (!deviceId) continue;
      if (!byDevice.has(deviceId)) byDevice.set(deviceId, []);
      byDevice.get(deviceId).push(id);
    }

    const sections = [];
    for (const [deviceId, entityIds] of byDevice) {
      const device = hass.devices?.[deviceId];
      const name = device
        ? (device.name_by_user || device.name ||
           localize(hass, "ui.panel.lovelace.strategy.home.unnamed_device"))
        : localize(hass, "ui.panel.lovelace.strategy.home.unnamed_device");

      sections.push({
        type: "grid",
        cards: [
          {
            type: "heading",
            heading: name,
            tap_action: (isAdmin && device)
              ? { action: "navigate", navigation_path: `/config/devices/device/${device.id}` }
              : { action: "none" },
          },
          {
            type: "entities",
            entities: entityIds.map((e) => ({ entity: e, name: { type: "entity" } })),
          },
        ],
      });
    }

    // Leer: Empty-State-Karte
    if (!sections.length) {
      return {
        type: "panel",
        cards: [{
          type: "empty-state",
          icon: "mdi:check-all",
          content_only: true,
          title: localize(hass, "ui.panel.lovelace.strategy.home-other-devices.all_organized_title"),
          content: localize(hass, "ui.panel.lovelace.strategy.home-other-devices.all_organized_content"),
        }],
      };
    }

    // 2–3 Spalten (wie Original: clamp(sections.length, 2, 3))
    const maxColumns = Math.min(Math.max(sections.length, 2), 3);
    if (sections.length === 1) sections[0].column_span = 2;

    return {
      type: "sections",
      header: { badges_position: "bottom" },
      max_columns: maxColumns,
      sections: applyCardTypes({ sections }, config.card_types, hass, config.card_options).sections,
    };
  }
}
