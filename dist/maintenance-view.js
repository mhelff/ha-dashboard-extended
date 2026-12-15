/**
 * View-Strategy „Wartung“ – custom:dashboard-extended-maintenance
 * (1:1 nach src/panels/maintenance/strategies/maintenance-view-strategy.ts, HA-Frontend dev-Branch)
 *
 * Batterie- und Problem-Sensoren nach Etage und Raum. Die Filter für „niedrige Batterie“,
 * „Problem“ und „nicht verfügbar“ nutzt auch die Wartungs-Zusammenfassung der Übersicht.
 */
const V = new URL(import.meta.url).search;
const {
  StrategyBase, localize, computeDomain, entityAreaId, floorDefaultIcon, findFilteredEntities,
  applyCardTypes, formattedStateTemplate, VIEW_PATHS, areaViewPath,
} = await import(new URL(`./strategy-helpers.js${V}`, import.meta.url));

export const MAINTENANCE_VIEW_PATH = VIEW_PATHS.maintenance;

/** maintenanceEntityFilters (1:1) – ohne entity_category, Batterie-Sensoren sind oft Diagnose. */
export const MAINTENANCE_ENTITY_FILTERS = [
  { domain: "sensor", device_class: ["battery"] },
  { domain: "binary_sensor", device_class: ["battery", "problem"] },
];

export const findMaintenanceEntities = (hass) =>
  findFilteredEntities(hass, MAINTENANCE_ENTITY_FILTERS);

export const LOW_BATTERY_THRESHOLD = 20;

/** findBatteryChargingEntity: Lade-Sensor (device_class battery_charging) am selben Gerät. */
export function batteryChargingEntity(hass, entityId) {
  const deviceId = hass.entities?.[entityId]?.device_id;
  if (!deviceId) return undefined;
  return Object.values(hass.entities).find(
    (e) => e.device_id === deviceId &&
      hass.states[e.entity_id]?.attributes?.device_class === "battery_charging"
  )?.entity_id;
}

/** filterLowBatteryEntities: binär „on“, oder Prozent ≤ 20 und nicht gerade am Laden. */
export function filterLowBatteryEntities(hass, entityIds) {
  return entityIds.filter((id) => {
    const state = hass.states[id]?.state ?? "";
    if (computeDomain(id) === "binary_sensor") {
      return state === "on" && hass.states[id]?.attributes?.device_class === "battery";
    }
    const value = parseFloat(state);
    if (isNaN(value) || value > LOW_BATTERY_THRESHOLD) return false;
    const charging = batteryChargingEntity(hass, id);
    return !charging || hass.states[charging]?.state !== "on";
  });
}

export const filterProblemEntities = (hass, entityIds) =>
  entityIds.filter((id) =>
    hass.states[id]?.attributes?.device_class === "problem" && hass.states[id]?.state === "on");

export const filterUnavailableBatteryEntities = (hass, entityIds) =>
  entityIds.filter((id) => hass.states[id]?.state === "unavailable");

/** Battery-Notes-Sensor („Batterie+“) mit Attribut battery_last_replaced? */
export const isBatteryNotesSensor = (hass, entityId) =>
  hass.entities?.[entityId]?.platform === "battery_notes" &&
  hass.states[entityId]?.attributes?.device_class === "battery";

/** „1 Tag“ / „n Tage“ in der Sprache des Benutzers (Intl), als Jinja-Ausdruck für varName. */
function daysExpression(hass, varName) {
  const fmt = new Intl.NumberFormat(hass.locale?.language ?? hass.language ?? "en",
    { style: "unit", unit: "day", unitDisplay: "long" });
  const one = fmt.format(1);
  const [before, after = ""] = fmt.format(2).split("2");
  return `(${JSON.stringify(one)} if ${varName} == 1 else `
    + `${JSON.stringify(before)} ~ ${varName} ~ ${JSON.stringify(after)})`;
}

/**
 * Battery-Notes-Kachel: wie die Wartungs-Kachel (Gerätename, Batterie-Symbol und -Farbe wie
 * batteryLevelIcon/batteryStateColorProperty im Frontend), dazu hinter dem Prozentwert die Tage
 * seit dem letzten Batteriewechsel (battery_last_replaced). Mushroom 5 Template-Card (Tile-Optik).
 */
export function batteryNotesCard(hass, entityId) {
  const deviceId = hass.entities?.[entityId]?.device_id;
  const device = deviceId ? hass.devices?.[deviceId] : undefined;
  const name = (device?.name_by_user || device?.name)?.trim()
    || hass.states[entityId]?.attributes?.friendly_name || entityId;
  const level = `{% set s = states('${entityId}') %}`;
  return {
    type: "custom:mushroom-template-card",
    entity: entityId,
    primary: name,
    secondary: formattedStateTemplate(hass, entityId)
      + `{% set r = state_attr('${entityId}', 'battery_last_replaced') %}`
      + `{% if r and as_datetime(r) %}{% set d = (now() - as_datetime(r)).days %}`
      + ` ({{ ${daysExpression(hass, "d")} }}){% endif %}`,
    icon: level + `{% if not s | is_number %}mdi:battery-unknown`
      + `{% elif s | float <= 5 %}mdi:battery-alert-variant-outline`
      + `{% else %}{% set r = ((s | float / 10) + 0.5) | int * 10 %}`
      + `{{ 'mdi:battery' if r >= 100 else 'mdi:battery-' ~ r }}{% endif %}`,
    color: level + `{% if s | is_number %}{% set x = s | float %}`
      + `{{ 'var(--state-sensor-battery-high-color)' if x >= 70 else `
      + `('var(--state-sensor-battery-medium-color)' if x >= 30 else `
      + `'var(--state-sensor-battery-low-color)') }}{% endif %}`,
  };
}

const mushroomInstalled = () =>
  !globalThis.customElements || !!globalThis.customElements.get("mushroom-template-card");

/** computeMaintenanceTileCard: Name = Gerät (bei Problem-Sensoren Gerät + Entität). */
function maintenanceTileCard(hass, entityId, config) {
  // Battery Notes: Tage seit Batteriewechsel (abschaltbar mit battery_notes_days: false) –
  // sofern für Sensoren kein eigener Kartentyp gewählt ist
  if (config.battery_notes_days !== false && isBatteryNotesSensor(hass, entityId) &&
      !config.card_types?.sensor && mushroomInstalled()) {
    return batteryNotesCard(hass, entityId);
  }
  if (!hass.entities?.[entityId]?.device_id) {
    return { type: "tile", entity: entityId, name: { type: "entity" } };
  }
  const isProblem = hass.states[entityId]?.attributes?.device_class === "problem";
  return {
    type: "tile",
    entity: entityId,
    name: isProblem ? [{ type: "device" }, { type: "entity" }] : { type: "device" },
  };
}

function processAreasForBattery(hass, areaIds, entities, config) {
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
    cards.push(...areaEntities.map((id) => maintenanceTileCard(hass, id, config)));
  }
  return cards;
}

export class MaintenanceViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const entities = findMaintenanceEntities(hass);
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
    const otherDevices = localize(hass, "ui.panel.lovelace.strategy.maintenance.other_devices");

    const sections = [];
    for (const floor of floors) {
      const areaCards = processAreasForBattery(hass, floorAreas.get(floor.floor_id) ?? [], entities,
        config);
      if (!areaCards.length) continue;
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading: floorCount > 1 ? floor.name : areasLabel,
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areaCards,
      ]});
    }
    if (unassignedAreas.length) {
      const areaCards = processAreasForBattery(hass, unassignedAreas, entities, config);
      if (areaCards.length) {
        // Original nutzt hier ebenfalls maintenance.other_devices
        sections.push({ type: "grid", column_span: 2, cards: [
          { type: "heading", heading: floorCount > 1 ? otherDevices : areasLabel },
          ...areaCards,
        ]});
      }
    }
    const unassigned = entities.filter((id) => entityAreaId(hass, id) === null);
    if (unassigned.length) {
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading",
          heading: sections.length
            ? otherDevices
            : localize(hass, "ui.panel.lovelace.strategy.maintenance.devices") },
        ...unassigned.map((id) => maintenanceTileCard(hass, id, config)),
      ]});
    }

    return applyCardTypes({ type: "sections", max_columns: 2, sections }, config.card_types, hass, config.card_options);
  }
}
