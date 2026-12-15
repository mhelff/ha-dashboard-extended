/**
 * View-Strategy „Licht“ – custom:dashboard-extended-light
 * (1:1 nach src/panels/light/strategies/light-view-strategy.ts, HA-Frontend dev-Branch)
 *
 * Module werden mit derselben ?v=-Version geladen wie diese Datei.
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));
const [{ LARGE_SCREEN, SMALL_SCREEN }, helpers] = await Promise.all([
  load("view-columns-conditions.js"),
  load("strategy-helpers.js"),
]);
const { StrategyBase, localize, computeDomain, entityAreaId, floorDefaultIcon, applyCardTypes,
        VIEW_PATHS, areaViewPath } = helpers;

export const LIGHT_VIEW_PATH = VIEW_PATHS.light;

/** lightEntityFilters (1:1) */
export const LIGHT_ENTITY_FILTERS = [{ domain: "light", entity_category: "none" }];

/** Sichtbare Lichter (lightEntityFilters: Domain light, entity_category none, nicht versteckt). */
export function visibleLights(hass) {
  return Object.keys(hass.states).filter((id) => {
    if (computeDomain(id) !== "light") return false;
    const entry = hass.entities?.[id];
    return !entry?.hidden && !entry?.entity_category;
  });
}

function processAreasForLight(hass, areaIds, lights) {
  const cards = [];
  for (const areaId of areaIds) {
    const area = hass.areas[areaId];
    if (!area) continue;
    const areaLights = lights.filter((id) => entityAreaId(hass, id) === areaId);
    if (!areaLights.length) continue;

    const anyOn = {
      condition: "or",
      conditions: areaLights.map((id) => ({ condition: "state", entity: id, state: "on" })),
    };
    cards.push({
      type: "heading",
      heading_style: "subtitle",
      heading: area.name,
      // relativer Pfad wie in der HA-Home-Strategy → Raum-Unterseite dieses Dashboards
      tap_action: { action: "navigate", navigation_path: areaViewPath(area.area_id) },
      badges: [
        {
          type: "button", icon: "mdi:power",
          text: localize(hass, "ui.panel.lovelace.strategy.light.off"),
          label: localize(hass, "ui.panel.lovelace.strategy.light.turn_on_area", { area: area.name }),
          tap_action: { action: "perform-action", perform_action: "light.turn_on",
                        target: { area_id: area.area_id } },
          visibility: [SMALL_SCREEN, { condition: "not", conditions: [anyOn] }],
        },
        {
          type: "button", icon: "mdi:power", color: "orange",
          text: localize(hass, "ui.panel.lovelace.strategy.light.on"),
          label: localize(hass, "ui.panel.lovelace.strategy.light.turn_off_area", { area: area.name }),
          tap_action: { action: "perform-action", perform_action: "light.turn_off",
                        target: { area_id: area.area_id } },
          visibility: [SMALL_SCREEN, anyOn],
        },
      ],
    });
    // Toggle-Group für Desktop
    cards.push({
      type: "toggle-group", color: "amber", entities: areaLights,
      visibility: [LARGE_SCREEN], grid_options: { columns: 6, rows: 1 },
    });
    areaLights.forEach((id, i) => {
      // Platzhalter vor jeder 3. Kachel, damit die Kacheln bündig neben der Toggle-Group stehen
      if (i % 3 === 0 && i !== 0) {
        cards.push({ type: "vertical-stack", cards: [],
                     visibility: [LARGE_SCREEN], grid_options: { columns: 6, rows: 1 } });
      }
      cards.push({ type: "tile", entity: id });
    });
  }
  return cards;
}

export class LightViewStrategy extends StrategyBase {
  // Default-Abhängigkeiten (entities, devices, areas, floors) explizit gemacht
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const lights = visibleLights(hass);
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

    const sections = [];
    for (const floor of floors) {
      const areaCards = processAreasForLight(hass, floorAreas.get(floor.floor_id) ?? [], lights);
      if (!areaCards.length) continue;
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading: floorCount > 1 ? floor.name : areasLabel,
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areaCards,
      ]});
    }
    if (unassignedAreas.length) {
      const areaCards = processAreasForLight(hass, unassignedAreas, lights);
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
    const unassignedLights = lights.filter((id) => entityAreaId(hass, id) === null);
    if (unassignedLights.length) {
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading",
          heading: sections.length
            ? localize(hass, "ui.panel.lovelace.strategy.light.other_lights")
            : localize(hass, "ui.panel.lovelace.strategy.light.lights") },
        ...unassignedLights.map((id) => ({ type: "tile", entity: id })),
      ]});
    }

    return applyCardTypes({ type: "sections", max_columns: 2, sections }, config.card_types, hass, config.card_options);
  }
}