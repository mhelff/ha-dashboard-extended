/**
 * View-Strategy „Raum“ – custom:dashboard-extended-area
 * (1:1 nach src/panels/lovelace/strategies/home/home-area-view-strategy.ts, HA-Frontend dev-Branch)
 *
 * Reihenfolge wie im Original: Beleuchtung · Raumklima · Sicherheit · Mediaplayer · Szenen ·
 * alle übrigen Entitäten nach Gerät (mit Batterie-Badge) · Automationen.
 *
 * Erweiterung window_sensors: Fenstersensoren (binary_sensor, Klasse window) stehen im Original
 * unter Klima UND Sicherheit; "climate" bzw. "security" zeigt sie nur in diesem Abschnitt.
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));
const [helpers, { LIGHT_VIEW_PATH, LIGHT_ENTITY_FILTERS }, { CLIMATE_VIEW_PATH, CLIMATE_ENTITY_FILTERS },
       { SECURITY_VIEW_PATH, SECURITY_ENTITY_FILTERS }, { MAINTENANCE_ENTITY_FILTERS },
       { MEDIA_PLAYERS_VIEW_PATH, MEDIA_PLAYER_ENTITY_FILTERS }, { summaryLabel, SUMMARY_META }] =
  await Promise.all([
    load("strategy-helpers.js"),
    load("light-view.js"),
    load("climate-view.js"),
    load("security-view.js"),
    load("maintenance-view.js"),
    load("media-players-view.js"),
    load("home-shortcuts.js"),
  ]);
const { StrategyBase, localize, entityAreaId, entityFilter, areaTileCard, areaTileCards, applyCardTypes } = helpers;
const { t } = await load("i18n.js");

/** HOME_SUMMARIES_FILTERS (home-summaries.ts) – alerts/energy haben keine Filter. */
const SUMMARY_FILTERS = {
  light: LIGHT_ENTITY_FILTERS,
  climate: CLIMATE_ENTITY_FILTERS,
  security: SECURITY_ENTITY_FILTERS,
  media_players: MEDIA_PLAYER_ENTITY_FILTERS,
  maintenance: MAINTENANCE_ENTITY_FILTERS,
  persons: [{ domain: "person" }],
};

/** findEntities (entity_filter.ts): Filter außen, Entitäten innen, ohne Doppelte. */
function findEntities(entityIds, filterFns) {
  const seen = new Set();
  const result = [];
  for (const matches of filterFns) {
    for (const id of entityIds) {
      if (!seen.has(id) && matches(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  return result;
}

/** computeDeviceName (compute_device_name.ts) */
const computeDeviceName = (device) => (device.name_by_user || device.name)?.trim();

export class HomeAreaViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "panels"];

  static async generate(config, hass) {
    // wie im Original (\u201eArea not provided\u201c / \u201eUnknown area\u201c), aber \u00fcbersetzt
    if (!config.area) throw new Error(t(hass, "area_missing"));
    const area = hass.areas?.[config.area];
    if (!area) throw new Error(t(hass, "area_unknown", { area: config.area }));

    const isAdmin = !!hass.user?.is_admin;
    const sections = [];
    const badges = [];
    if (area.temperature_entity_id) {
      badges.push({ entity: area.temperature_entity_id, type: "entity", color: "red" });
    }
    if (area.humidity_entity_id) {
      badges.push({ entity: area.humidity_entity_id, type: "entity", color: "indigo" });
    }

    // computeAreaTileCardConfig(hass, true)
    const tile = (id) => areaTileCard(hass, id, true);
    // generateEntityFilter({ area }): Entität bzw. Gerät im Bereich, nicht versteckt, mit Zustand
    const areaEntities = Object.keys(hass.states).filter((id) =>
      !hass.entities?.[id]?.hidden && entityAreaId(hass, id) === area.area_id);

    const bySummary = Object.fromEntries(Object.entries(SUMMARY_FILTERS).map(([key, filters]) =>
      [key, findEntities(areaEntities, filters.map((f) => entityFilter(hass, f)))]));
    const isWindowSensor = entityFilter(hass, { domain: "binary_sensor", device_class: "window" });
    if (config.window_sensors === "climate") bySummary.security = bySummary.security.filter((id) => !isWindowSensor(id));
    if (config.window_sensors === "security") bySummary.climate = bySummary.climate.filter((id) => !isWindowSensor(id));
    const { light, climate, security, media_players: mediaPlayers } = bySummary;

    const summaryHeading = (key, path) => ({
      type: "heading",
      heading: summaryLabel(hass, key),
      icon: SUMMARY_META[key].icon,
      tap_action: { action: "navigate", navigation_path: path },
    });

    if (light.length) {
      const anyOn = {
        condition: "or",
        conditions: light.map((id) => ({ condition: "state", entity: id, state: "on" })),
      };
      sections.push({ type: "grid", cards: [
        { ...summaryHeading("light", LIGHT_VIEW_PATH),
          badges: [
            { type: "button", icon: "mdi:power",
              text: localize(hass, "ui.panel.lovelace.strategy.light.off"),
              label: localize(hass, "ui.panel.lovelace.strategy.light.turn_on_area", { area: area.name }),
              tap_action: { action: "perform-action", perform_action: "light.turn_on",
                            target: { area_id: area.area_id } },
              visibility: [{ condition: "not", conditions: [anyOn] }] },
            { type: "button", icon: "mdi:power", color: "orange",
              text: localize(hass, "ui.panel.lovelace.strategy.light.on"),
              label: localize(hass, "ui.panel.lovelace.strategy.light.turn_off_area", { area: area.name }),
              tap_action: { action: "perform-action", perform_action: "light.turn_off",
                            target: { area_id: area.area_id } },
              visibility: [anyOn] },
          ] },
        ...light.map(tile),
      ]});
    }
    if (climate.length) {
      sections.push({ type: "grid", cards: [summaryHeading("climate", CLIMATE_VIEW_PATH), ...climate.flatMap((id) => areaTileCards(hass, id, true))] });
    }
    if (security.length) {
      sections.push({ type: "grid", cards: [summaryHeading("security", SECURITY_VIEW_PATH), ...security.flatMap((id) => areaTileCards(hass, id, true))] });
    }
    if (mediaPlayers.length) {
      sections.push({ type: "grid", cards: [
        summaryHeading("media_players", MEDIA_PLAYERS_VIEW_PATH), ...mediaPlayers.map(tile)] });
    }

    // Entitäten aus den Zusammenfassungen (ohne Wartung) erscheinen nicht noch einmal beim Gerät
    const { maintenance: _maintenance, ...shown } = bySummary;
    const summaryEntities = new Set(Object.values(shown).flat());

    const scenes = areaEntities.filter(entityFilter(hass, { domain: "scene", entity_category: "none" }));
    if (scenes.length) {
      sections.push({ type: "grid", cards: [
        { type: "heading", heading: localize(hass, "ui.panel.lovelace.strategy.home.scenes"),
          icon: "mdi:palette",
          ...(isAdmin ? { tap_action: { action: "navigate", navigation_path: "/config/scene/dashboard" } } : {}) },
        ...scenes.map(tile),
      ]});
    }

    const automations = areaEntities.filter(
      entityFilter(hass, { domain: "automation", entity_category: "none" }));

    // Übrige Entitäten nach Gerät gruppiert
    const others = areaEntities.filter((id) =>
      !summaryEntities.has(id) && !scenes.includes(id) && !automations.includes(id)
      // Flügelsensoren (wing_state) nicht doppelt zeigen – werden über den binary_sensor expandiert
      && !(hass.entities[id]?.platform === "extended_window_status" && hass.entities[id]?.translation_key === "wing_state"));
    const byDevice = new Map();
    const unassigned = [];
    for (const id of others) {
      const deviceId = hass.entities?.[id]?.device_id;
      const device = deviceId ? hass.devices?.[deviceId] : undefined;
      if (!device) { unassigned.push(id); continue; }
      if (!byDevice.has(device.id)) byDevice.set(device.id, []);
      byDevice.get(device.id).push(id);
    }
    const groups = [...byDevice.entries()];
    if (unassigned.length) groups.push(["unassigned", unassigned]);

    const isBattery = entityFilter(hass, { domain: "sensor", device_class: "battery" });
    const isPrimary = entityFilter(hass, { entity_category: "none" });
    const deviceSections = [];
    for (const [deviceId, ids] of groups) {
      const batteries = ids.filter(isBattery);
      const entities = ids.filter((id) => !isBattery(id) && isPrimary(id));
      if (!entities.length) continue;
      const device = hass.devices?.[deviceId];
      const heading = device
        ? computeDeviceName(device) ||
          localize(hass, "ui.panel.lovelace.strategy.home.unnamed_device")
        : localize(hass, "ui.panel.lovelace.strategy.home.others");
      deviceSections.push({ type: "grid", cards: [
        { type: "heading", heading,
          ...(isAdmin && device
            ? { tap_action: { action: "navigate", navigation_path: `/config/devices/device/${device.id}` } }
            : {}),
          badges: batteries.slice(0, 1).map((e) => ({
            entity: e, type: "entity", tap_action: { action: "more-info" } })) },
        ...entities.map((e) => ({ ...tile(e), name: { type: "entity" } })),
      ]});
    }
    if (deviceSections.length) {
      sections.push({ type: "grid", column_span: 3,
        cards: [{ type: "heading", heading_style: "subtitle", heading: "" }] });
      sections.push(...deviceSections);
    }

    if (automations.length) {
      sections.push({ type: "grid", cards: [
        { type: "heading",
          heading: localize(hass, "ui.panel.lovelace.strategy.home.automations"),
          icon: "mdi:robot",
          ...(isAdmin ? { tap_action: { action: "navigate", navigation_path: "/config/automation/dashboard" } } : {}) },
        ...automations.map(tile),
      ]});
    }

    if (!sections.length) {
      return { type: "panel", cards: [{
        type: "empty-state",
        icon: area.icon || "mdi:shape-square-rounded-plus",
        content_only: true,
        title: localize(hass, "ui.panel.lovelace.strategy.home-area.no_devices_title"),
        content: localize(hass, "ui.panel.lovelace.strategy.home-area.no_devices_content"),
      }] };
    }

    // 2–3 Spalten; eine einzelne Section doppelt breit (sonst schmaler Header)
    if (sections.length === 1) sections[0].column_span = 2;
    return applyCardTypes({
      type: "sections",
      header: { badges_position: "bottom" },
      max_columns: Math.min(Math.max(sections.length, 2), 3),
      sections,
      badges,
    }, config.card_types, hass, config.card_options);
  }
}
