/**
 * View-Strategy „Sicherheit“ – custom:dashboard-extended-security
 * (1:1 nach src/panels/security/strategies/security-view-strategy.ts und security-alerts.ts,
 *  HA-Frontend dev-Branch)
 *
 * Optionen wie SecurityFrontendSystemData:
 *   favorite_entities: [entity_id, …]                   – oben angeheftet
 *   alert_entities:    [{ entity, severity? }, …]       – „Aktive Warnungen“ in der Sidebar
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));
const {
  StrategyBase, localize, computeDomain, entityAreaId, floorDefaultIcon, favoriteCard, areaTileCard,
  entityFilter, findFilteredEntities, applyCardTypes, VIEW_PATHS, areaViewPath, areaTileCards,
} = await load("strategy-helpers.js");

export const SECURITY_VIEW_PATH = VIEW_PATHS.security;

/** securityEntityFilters (1:1) */
export const SECURITY_ENTITY_FILTERS = [
  { domain: "camera", entity_category: "none" },
  { domain: "alarm_control_panel", entity_category: "none" },
  { domain: "lock", entity_category: "none" },
  { domain: "cover", device_class: ["door", "garage", "gate", "window"], entity_category: "none" },
  {
    domain: "binary_sensor",
    device_class: [
      "lock", // Schlösser
      "door", "window", "garage_door", "opening", // Öffnungen
      "carbon_monoxide", "gas", "glass_break", "moisture", "safety", "smoke", "tamper", // Gefahren
    ],
    entity_category: "none",
  },
  // Sabotage-Sensoren auch als Diagnose-Entität
  { domain: "binary_sensor", device_class: ["tamper"], entity_category: "diagnostic" },
];

export const findSecurityEntities = (hass) => findFilteredEntities(hass, SECURITY_ENTITY_FILTERS);

export const isSecurityEntity = (hass, entityId) =>
  SECURITY_ENTITY_FILTERS.some((filter) => entityFilter(hass, filter)(entityId));

// ── Warnungen (security-alerts.ts / common/entity/alert_active.ts) ─────────
const ALERT_DOMAINS = ["alarm_control_panel", "binary_sensor", "cover", "lock"];
const DANGER_CLASSES = ["carbon_monoxide", "gas", "glass_break", "moisture", "safety", "smoke"];

function alertActiveStates(entityId) {
  switch (computeDomain(entityId)) {
    case "alarm_control_panel": return ["triggered"];
    case "cover": return ["open"];
    case "lock": return ["jammed", "unlocked", "open"];
    default: return ["on"];
  }
}

export function alertSeverity(alertEntity, stateObj) {
  if (alertEntity.severity) return alertEntity.severity;
  if (!stateObj) return "warning";
  const domain = computeDomain(alertEntity.entity);
  if (domain === "alarm_control_panel") return "alert";
  if (domain === "binary_sensor" && DANGER_CLASSES.includes(stateObj.attributes?.device_class)) {
    return "alert";
  }
  return "warning";
}

export function alertCard(hass, alertEntity) {
  const states = alertActiveStates(alertEntity.entity);
  return {
    type: "alert",
    entity: alertEntity.entity,
    alert_color: alertSeverity(alertEntity, hass.states[alertEntity.entity]) === "alert" ? "red" : "amber",
    visibility: [{ condition: "state", entity: alertEntity.entity,
                   state: states.length === 1 ? states[0] : states }],
  };
}

// ── Bereiche ───────────────────────────────────────────────────────────────────────────────
function processAreasForSecurity(hass, areaIds, entities) {
  const cards = [];
  for (const areaId of areaIds) {
    const area = hass.areas[areaId];
    if (!area) continue;
    const areaEntities = entities.filter((id) => entityAreaId(hass, id) === areaId);
    if (!areaEntities.length) continue;
    cards.push({
      type: "heading",
      heading_style: "subtitle",
      heading: area.name,
      tap_action: { action: "navigate", navigation_path: areaViewPath(area.area_id) },
    });
    // computeAreaTileCardConfig(hass, false): ohne Features, Kamera als Bild
    cards.push(...areaEntities.flatMap((id) => areaTileCards(hass, id, false)));
  }
  return cards;
}

export class SecurityViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const entities = findSecurityEntities(hass);
    const sections = [];

    const favorites = (config.favorite_entities ?? []).filter((id) => isSecurityEntity(hass, id));
    if (favorites.length) {
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading_style: "title",
          heading: localize(hass, "ui.panel.lovelace.strategy.security.favorites") },
        ...favorites.map(favoriteCard),
      ]});
    }

    const floors = Object.values(hass.floors ?? {});
    const floorAreas = new Map();
    const unassignedAreas = [];
    for (const area of Object.values(hass.areas ?? {})) {
      if (area.floor_id) {
        if (!floorAreas.has(area.floor_id)) floorAreas.set(area.floor_id, []);
        floorAreas.get(area.floor_id).push(area.area_id);
      } else unassignedAreas.push(area.area_id);
    }
    const floorCount = floors.length + (unassignedAreas.length ? 1 : 0);
    const areasLabel = localize(hass, "ui.panel.lovelace.strategy.home.areas");

    for (const floor of floors) {
      const areaCards = processAreasForSecurity(hass, floorAreas.get(floor.floor_id) ?? [], entities);
      if (!areaCards.length) continue;
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading: floorCount > 1 ? floor.name : areasLabel,
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areaCards,
      ]});
    }
    if (unassignedAreas.length) {
      const areaCards = processAreasForSecurity(hass, unassignedAreas, entities);
      if (areaCards.length) {
        sections.push({ type: "grid", column_span: 2, cards: [
          { type: "heading",
            heading: floorCount > 1
              ? localize(hass, "ui.panel.lovelace.strategy.home.other_areas")
              : areasLabel },
          ...areaCards,
        ]});
      }
    }

    const devicesLabel = localize(hass, "ui.panel.lovelace.strategy.security.devices");
    const unassigned = entities.filter((id) => entityAreaId(hass, id) === null);
    if (unassigned.length) {
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading",
          heading: sections.length
            ? localize(hass, "ui.panel.lovelace.strategy.security.other_devices")
            : devicesLabel },
        ...unassigned.flatMap((id) => areaTileCards(hass, id, false)),
      ]});
    }

    // ── Sidebar: aktive Warnungen + Aktivität (Logbuch der Sicherheits-Entitäten und Personen)
    const activityLabel = localize(hass, "ui.panel.lovelace.strategy.security.activity");
    const sidebarSections = [];
    const alertCards = (config.alert_entities ?? [])
      .filter((a) => ALERT_DOMAINS.includes(computeDomain(a.entity)))
      .map((a) => alertCard(hass, a));
    const anyAlertVisible = {
      condition: "or",
      conditions: alertCards.map((c) => ({ condition: "and", conditions: c.visibility })),
    };
    if (alertCards.length) {
      sidebarSections.push({ type: "grid", visibility: [anyAlertVisible], cards: [
        { type: "heading", heading_style: "title",
          heading: localize(hass, "ui.panel.lovelace.strategy.security.active_alerts") },
        ...alertCards.map((c) => ({ ...c, grid_options: { columns: 12 } })),
      ]});
    }

    const persons = Object.keys(hass.states).filter((id) => computeDomain(id) === "person");
    const logbookIds = [...entities, ...persons];
    const hasLogbookSection = !!hass.config?.components?.includes("logbook") && logbookIds.length > 0;
    if (hasLogbookSection) {
      sidebarSections.push({ type: "grid", cards: [
        { type: "heading", heading: activityLabel, heading_style: "title" },
        { type: "logbook", target: { entity_id: logbookIds }, hours_to_show: 24,
          grid_options: { columns: 12 } },
      ]});
    }

    return applyCardTypes({
      type: "sections",
      max_columns: 3,
      sections,
      ...(sidebarSections.length ? {
        sidebar: {
          sections: sidebarSections,
          ...(!hasLogbookSection && alertCards.length ? { visibility: [anyAlertVisible] } : {}),
          content_label: devicesLabel,
          sidebar_label: activityLabel,
        },
      } : {}),
    }, config.card_types, hass, config.card_options);
  }
}