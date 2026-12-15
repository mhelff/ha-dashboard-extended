/**
 * View-Strategy „Klima“ – custom:dashboard-extended-climate
 * (1:1 nach src/panels/climate/strategies/climate-view-strategy.ts, HA-Frontend dev-Branch)
 *
 * Pro Raum: Temperatur und Luftfeuchte des Bereichs mit Verlauf, dann Heizungen, Lüfter,
 * Luftbefeuchter, Warmwasser, Beschattung und Fensterkontakte.
 */
const V = new URL(import.meta.url).search;
const {
  StrategyBase, localize, entityAreaId, floorDefaultIcon, entityFilter, findFilteredEntities,
  areaTileCard, getAreasFloorHierarchy, applyCardTypes, VIEW_PATHS, areaViewPath,
} = await import(new URL(`./strategy-helpers.js${V}`, import.meta.url));

export const CLIMATE_VIEW_PATH = VIEW_PATHS.climate;

/** climateEntityFilters (1:1) */
export const CLIMATE_ENTITY_FILTERS = [
  { domain: "climate", entity_category: "none" },
  { domain: "humidifier", entity_category: "none" },
  { domain: "fan", entity_category: "none" },
  { domain: "water_heater", entity_category: "none" },
  {
    domain: "cover",
    device_class: ["awning", "blind", "curtain", "shade", "shutter", "window", "none"],
    entity_category: "none",
  },
  { domain: "binary_sensor", device_class: ["window"], entity_category: "none" },
];

/** hasClimateEntities: Bereichs-Temperatur/-Feuchte vorhanden oder irgendeine Klima-Entität. */
export function hasClimateEntities(hass) {
  const hasAreaSensor = Object.values(hass.areas ?? {}).some(
    (area) =>
      (area.temperature_entity_id && hass.states[area.temperature_entity_id]) ||
      (area.humidity_entity_id && hass.states[area.humidity_entity_id])
  );
  if (hasAreaSensor) return true;
  const ids = Object.keys(hass.states);
  return CLIMATE_ENTITY_FILTERS.some((filter) => ids.some(entityFilter(hass, filter)));
}

function processAreasForClimate(hass, areaIds, entities) {
  const cards = [];
  for (const areaId of areaIds) {
    const area = hass.areas[areaId];
    if (!area) continue;
    const areaEntities = entities.filter((id) => entityAreaId(hass, id) === areaId);
    const areaCards = [];

    // Temperatur und Luftfeuchte des Bereichs mit Verlaufsgrafik
    const tempId = area.temperature_entity_id;
    if (tempId && hass.states[tempId]) {
      areaCards.push({
        ...areaTileCard(hass, tempId),
        name: localize(hass, "component.sensor.entity_component.temperature.name"),
        features: [{ type: "trend-graph" }],
      });
    }
    const humId = area.humidity_entity_id;
    if (humId && hass.states[humId]) {
      areaCards.push({
        ...areaTileCard(hass, humId),
        name: localize(hass, "component.sensor.entity_component.humidity.name"),
        features: [{ type: "trend-graph" }],
      });
    }

    for (const id of areaEntities) {
      if (id === tempId || id === humId) continue;
      const deviceClass = hass.states[id]?.attributes?.device_class;
      areaCards.push(deviceClass === "temperature" || deviceClass === "humidity"
        ? { ...areaTileCard(hass, id), features: [{ type: "trend-graph" }] }
        : areaTileCard(hass, id));
    }

    if (areaCards.length) {
      cards.push({
        heading_style: "subtitle",
        type: "heading",
        heading: area.name,
        tap_action: { action: "navigate", navigation_path: areaViewPath(area.area_id) },
      });
      cards.push(...areaCards);
    }
  }
  return cards;
}

export class ClimateViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const hierarchy = getAreasFloorHierarchy(hass);
    const entities = findFilteredEntities(hass, CLIMATE_ENTITY_FILTERS);
    const floorCount = hierarchy.floors.length + (hierarchy.areas.length ? 1 : 0);
    const areasLabel = localize(hass, "ui.panel.lovelace.strategy.home.areas");
    const sections = [];

    for (const { id, areas } of hierarchy.floors) {
      const floor = hass.floors[id];
      const areaCards = processAreasForClimate(hass, areas, entities);
      if (!areaCards.length) continue;
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading: floorCount > 1 ? floor.name : areasLabel,
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areaCards,
      ]});
    }
    if (hierarchy.areas.length) {
      const areaCards = processAreasForClimate(hass, hierarchy.areas, entities);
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
    const unassigned = entities.filter((id) => entityAreaId(hass, id) === null);
    if (unassigned.length) {
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading",
          heading: sections.length
            ? localize(hass, "ui.panel.lovelace.strategy.climate.other_devices")
            : localize(hass, "ui.panel.lovelace.strategy.climate.devices") },
        ...unassigned.map((id) => areaTileCard(hass, id)),
      ]});
    }

    return applyCardTypes({ type: "sections", max_columns: 2, sections }, config.card_types, hass, config.card_options);
  }
}