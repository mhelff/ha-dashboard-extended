/**
 * View-Strategy „Medien“ – custom:dashboard-extended-media-players
 * (1:1 nach src/panels/lovelace/strategies/home/home-media-players-view-strategy.ts,
 *  HA-Frontend dev-Branch)
 *
 * Alle Mediaplayer als media-control-Karten, nach Etage und Raum.
 */
const V = new URL(import.meta.url).search;
const {
  StrategyBase, localize, entityAreaId, floorDefaultIcon, findFilteredEntities, getAreasFloorHierarchy,
  applyCardTypes, VIEW_PATHS, areaViewPath, MULTI_PLAYER_CARDS, withCardType,
} = await import(new URL(`./strategy-helpers.js${V}`, import.meta.url));

export const MEDIA_PLAYERS_VIEW_PATH = VIEW_PATHS.mediaPlayers;

/** HOME_SUMMARIES_FILTERS.media_players (1:1) */
export const MEDIA_PLAYER_ENTITY_FILTERS = [{ domain: "media_player", entity_category: "none" }];

export const findMediaPlayers = (hass) => findFilteredEntities(hass, MEDIA_PLAYER_ENTITY_FILTERS);

const mediaControlCard = (entityId) => ({ type: "media-control", entity: entityId });

function processAreasForMediaPlayers(hass, areaIds, entities) {
  const cards = [];
  for (const areaId of areaIds) {
    const area = hass.areas[areaId];
    if (!area) continue;
    const areaEntities = entities.filter((id) => entityAreaId(hass, id) === areaId);
    if (!areaEntities.length) continue;
    cards.push({
      heading_style: "subtitle",
      type: "heading",
      heading: area.name,
      // Original: relativ „areas-<id>“; hier die Raum-Unterseite dieses Dashboards
      tap_action: { action: "navigate", navigation_path: areaViewPath(area.area_id) },
    });
    cards.push(...areaEntities.map(mediaControlCard));
  }
  return cards;
}

export class MediaPlayersViewStrategy extends StrategyBase {
  static registryDependencies = ["entities", "devices", "areas", "floors"];

  static async generate(config, hass) {
    const home = getAreasFloorHierarchy(hass);
    const allPlayers = findMediaPlayers(hass);
    const floorCount = home.floors.length + (home.areas.length ? 1 : 0);
    const areasLabel = localize(hass, "ui.panel.lovelace.strategy.home.areas");
    const sections = [];

    // Maxi Media Player / Sonos gewählt: alle passenden Player in EINER Karte oben, in der
    // Reihenfolge der Seite (Etagen, Räume, ohne Bereich); übrige Player wie gehabt je Raum.
    const choice = config.card_types?.media_player;
    let entities = allPlayers;
    if (MULTI_PLAYER_CARDS[choice]) {
      const areaOrder = [...home.floors.flatMap((f) => f.areas), ...home.areas];
      const rank = (id) => {
        const i = areaOrder.indexOf(entityAreaId(hass, id));
        return i === -1 ? areaOrder.length : i;
      };
      const matching = allPlayers
        .filter((id) => withCardType(config.card_types, id, mediaControlCard(id), hass).type === choice)
        .sort((a, b) => rank(a) - rank(b));
      if (matching.length) {
        entities = allPlayers.filter((id) => !matching.includes(id));
        sections.push({ type: "grid", column_span: 2, cards: [
          { type: "heading", heading_style: "title",
            heading: localize(hass, "ui.panel.lovelace.strategy.home_media_players.media_players") },
          { type: choice, entityId: matching[0], entities: matching, grid_options: { columns: "full" } },
        ]});
      }
    }

    for (const { id, areas } of home.floors) {
      const floor = hass.floors[id];
      const areaCards = processAreasForMediaPlayers(hass, areas, entities);
      if (!areaCards.length) continue;
      sections.push({ type: "grid", column_span: 2, cards: [
        { type: "heading", heading: floorCount > 1 ? floor.name : areasLabel,
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areaCards,
      ]});
    }
    if (home.areas.length) {
      const areaCards = processAreasForMediaPlayers(hass, home.areas, entities);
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
            ? localize(hass, "ui.panel.lovelace.strategy.home_media_players.other_media_players")
            : localize(hass, "ui.panel.lovelace.strategy.home_media_players.media_players") },
        ...unassigned.map(mediaControlCard),
      ]});
    }

    return applyCardTypes({ type: "sections", max_columns: 2, sections }, config.card_types, hass, config.card_options);
  }
}