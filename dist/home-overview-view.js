/**
 * View-Strategy „Übersicht“ – custom:dashboard-extended-home
 * (nach src/panels/lovelace/strategies/home/home-overview-view-strategy.ts, HA-Frontend dev-Branch)
 *
 * Header (Begrüßung) · Lieblingsgeräte · Zusammenfassung (mobil) · Stockwerke mit Raumkacheln,
 * Zusammenfassungen in der Sidebar (Desktop). Raumkachel-Icon amber, wenn im Raum Licht an ist.
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));
const [{ LARGE_SCREEN, SMALL_SCREEN }, helpers, { LIGHT_VIEW_PATH, visibleLights },
       { SECURITY_VIEW_PATH, findSecurityEntities, alertSeverity, alertCard },
       { MAINTENANCE_VIEW_PATH, findMaintenanceEntities },
       { CLIMATE_VIEW_PATH, hasClimateEntities }, { MEDIA_PLAYERS_VIEW_PATH, findMediaPlayers },
       { resolveShortcutItems, CALENDAR_META }, { findOtherDeviceEntities, OTHER_DEVICES_VIEW_PATH }] = await Promise.all([
  load("view-columns-conditions.js"),
  load("strategy-helpers.js"),
  load("light-view.js"),
  load("security-view.js"),
  load("maintenance-view.js"),
  load("climate-view.js"),
  load("media-players-view.js"),
  load("home-shortcuts.js"),
  load("home-other-devices-view.js"),
]);
const { t } = await load("i18n.js");
const { StrategyBase, localize, computeDomain, entityAreaId, primaryEntities, favoriteCard,
        entityFilter, getAreasFloorHierarchy, floorDefaultIcon,
        withCardType, mergeMultiPlayerCards, areaViewPath, useAmPm, dateTimeTemplate, entityName,
        calendarColors } = helpers;

/**
 * Raumkachel wie im Original: computeAreaCard (home-overview-view-strategy.ts) – eingebaute
 * Bereichskarte `type: area`, kompakt, vertikal, Temperatur bei gesetztem temperature_entity_id,
 * 4×2 Raster, Tippen öffnet die Raumseite (hier relativer Pfad).
 *
 * Erweiterung Lichtstatus: `color` der Bereichskarte ist statisch (kein Template), daher je Raum
 * zwei Varianten mit Sichtbarkeitsbedingung (hui-card wertet `visibility` je Karte aus): amber,
 * solange die Raum-Lichtgruppe light.<area_id> (ohne Gruppe: eines der Raumlichter) an ist,
 * sonst die Standardfarbe der Karte. Es ist immer genau eine Variante sichtbar.
 *
 * Optionen (Einstellungen der Übersicht):
 *   area_card: custom:<karte>     installierte Bereichskarte statt der eingebauten; sie bekommt
 *                                  Bereich und Tippen-Aktion, Größe und Inhalt nach ihren
 *                                  eigenen Standardwerten (getGridOptions der Karte)
 *   area_light_status: false       kein Lichtstatus (nur eingebaute Bereichskarte)
 *   area_temperature: false        keine Temperatur (nur eingebaute Bereichskarte)
 *   area_card_options: { type, … } Grundeinstellungen aus dem Karteneditor für alle Bereichskacheln;
 *                                  nur für Karten dieses Typs, ohne AREA_FIXED_KEYS
 */
export const AREA_FIXED_KEYS = new Set(["type", "area", "tap_action", "visibility"]);

export function areaCards(hass, area, areaLights, options = {}) {
  const tap_action = { action: "navigate", navigation_path: areaViewPath(area.area_id) };
  const extra = (type) => (options.area_card_options?.type === type
    ? Object.fromEntries(Object.entries(options.area_card_options).filter(([k]) => !AREA_FIXED_KEYS.has(k)))
    : {});
  const custom = options.area_card;
  if (custom && custom !== "area"
      && (!globalThis.customElements || globalThis.customElements.get(custom.replace(/^custom:/, "")))) {
    return [{ ...extra(custom), type: custom, area: area.area_id, tap_action }];
  }
  const card = {
    type: "area",
    area: area.area_id,
    display_type: "compact",
    sensor_classes: area.temperature_entity_id && options.area_temperature !== false ? ["temperature"] : [],
    tap_action,
    vertical: true,
    grid_options: { rows: 2, columns: 4 },
    ...extra("area"),
  };
  const groupId = `light.${area.area_id}`;
  const watched = options.area_light_status === false ? []
    : areaLights.includes(groupId) ? [groupId] : areaLights;
  if (!watched.length) return [card];
  const on = watched.map((entity) => ({ condition: "state", entity, state: "on" }));
  const off = watched.map((entity) => ({ condition: "state", entity, state_not: "on" }));
  return [
    { ...card, color: "amber",
      visibility: on.length === 1 ? on : [{ condition: "or", conditions: on }] },
    { ...card, visibility: off },
  ];
}

/**
 * Speicherschlüssel einer einklappbaren Section: optionale id, sonst der Titel (Umlaute vereinfacht,
 * „Müll“ → section-mull); gleiche Schlüssel bekommen den Index angehängt.
 */
function sectionKey(opts, index, used) {
  const raw = String(opts.id ?? opts.title ?? opts.icon).replace(/ß/g, "ss").normalize("NFKD")
    .replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  let key = `section-${raw || index}`;
  if (used.has(key)) key = `${key}-${index}`;
  used.add(key);
  return key;
}

/**
 * Eigene Sektionen (Erweiterung): frei konfigurierbare Sections mit beliebigen Karten, direkt
 * nach den Favoriten – z. B. für Abfahrtstafeln, Kameras oder Müllkalender.
 *   custom_sections:
 *     - title: Abfahrten              # optional (ohne Titel und Symbol keine Überschrift)
 *       icon: mdi:bus-clock           # optional
 *       cards:
 *         - type: custom:content-card-another-mvg
 *           entity: sensor.fasanerie
 * Karten ohne grid_options nehmen auf dem Desktop ein Drittel der Breite ein (mehrere Karten
 * nebeneinander), mobil die volle Breite. Sektionen ohne Karten entfallen.
 * collapsible: true macht die Section per Klick auf die Überschrift ein-/ausklappbar (braucht
 * Titel oder Symbol; Zustand je Gerät gemerkt). Sie startet zugeklappt, collapsed: false lässt
 * sie anfangs offen. Der gemerkte Zustand hängt an id (optional) oder Titel.
 * enabled: false blendet die Section aus, ohne sie aus der Konfiguration zu löschen.
 */
export function customSection(opts, index = 0, used = new Set()) {
  const cards = (Array.isArray(opts?.cards) ? opts.cards : [])
    .filter((c) => c && typeof c === "object" && c.type)
    .map((c) => (c.grid_options ? c : { ...c, grid_options: { columns: 12 } }));
  if (!cards.length) return null;
  const heading = opts.title || opts.icon
    ? [{ type: "heading", heading_style: "title", heading: opts.title ?? "",
         ...(opts.icon ? { icon: opts.icon } : {}) }]
    : [];
  // Schlüssel auch für ausgeblendete Sections vergeben, damit sich die Schlüssel der übrigen
  // (Index-Anhang bei gleichem Titel) beim Ein-/Ausblenden nicht verschieben
  const storageKey = opts.collapsible && heading.length ? sectionKey(opts, index, used) : undefined;
  if (opts.enabled === false) return null;
  if (storageKey) {
    return {
      type: "grid", column_span: 3, cards: [{
        type: "custom:dashboard-extended-collapsible-card", title: opts.title ?? "",
        ...(opts.icon ? { icon: opts.icon } : {}), collapsed: opts.collapsed !== false,
        storage_key: storageKey, cards, grid_options: { columns: "full" },
      }],
    };
  }
  return { type: "grid", column_span: 3, cards: [...heading, ...cards] };
}

export function customSections(sections) {
  const used = new Set();
  return (Array.isArray(sections) ? sections : []).map((s, i) => customSection(s, i, used)).filter(Boolean);
}

/**
 * Wetter-Entität: die konfigurierte (falls vorhanden), sonst wie im Original die alphabetisch
 * erste sichtbare weather-Entität ohne Kategorie.
 */
export function resolveWeatherEntity(hass, configured) {
  if (configured && hass.states[configured]) return configured;
  return Object.keys(hass.states)
    .filter(entityFilter(hass, { domain: "weather", entity_category: "none" }))
    .sort()[0];
}

/**
 * Karte der Wetter-Zusammenfassung. Original (summaryCardBuilders.weather): Kachel mit Name
 * „Wetter“ und Temperatur + Zustand. Erweiterung:
 *   weather_card: <kartentyp>          andere Karte (eingebaut wie weather-forecast oder installiert);
 *                                      nicht installierte eigene Karten fallen auf die Kachel zurück
 *   weather_card_options: { type, … }  Abweichungen aus dem Karteneditor, nur für diesen Kartentyp
 * Exportiert für den Editor (Basis für Vorschau und Abweichungen).
 */
export function weatherCard(hass, entityId, config = {}) {
  const original = {
    type: "tile", entity: entityId,
    name: localize(hass, "ui.panel.lovelace.strategy.home.summary_list.weather"),
    state_content: ["temperature", "state"],
  };
  const domain = computeDomain(entityId);
  return withCardType(config.weather_card ? { [domain]: config.weather_card } : undefined,
    entityId, original, hass,
    config.weather_card_options ? { [domain]: config.weather_card_options } : undefined);
}

const mushroomInstalled = () =>
  !globalThis.customElements || !!globalThis.customElements.get("mushroom-template-card");

/**
 * Kalender in den Zusammenfassungen (Erweiterung, Eintrag { type: "calendar", entity, path? }).
 * Zeile 1: Name des Kalenders (Entitätsname ohne Gerät/Integration). Zeile 2: nächster Termin (Attribute message/start_time/all_day
 * der Kalender-Entität) als „Titel · Heute/Morgen/Wochentag, Datum, Uhrzeit“ – Tagesangaben
 * wie im Kalender-Dialog des Frontends (more-info-calendar.ts: today/tomorrow,
 * formatDateWeekdayDay, formatTime). Reaktiv per Jinja in einer Mushroom-Template-Card
 * (Kachel-Optik); ohne Mushroom eine Kachel mit Titel und Beginn des Termins.
 * Farbe: die Farbe des Kalenders aus seinen Einstellungen (options.color, siehe calendarColors);
 * ohne eigene Farbe wie die Kachel des Originals die Zustandsfarbe (aktiv bei laufendem Termin).
 * Tippen: path → dorthin navigieren, sonst Termine des Kalenders (more-info).
 * Exportiert für Tests.
 */
export function calendarCard(hass, entityId, options = {}) {
  const name = entityName(hass, entityId);
  const icon = hass.entities?.[entityId]?.icon || CALENDAR_META.icon;
  const tap_action = options.path
    ? { action: "navigate", navigation_path: options.path }
    : { action: "more-info" };
  if (!mushroomInstalled()) {
    return { type: "tile", entity: entityId, name, icon, ...(options.color ? { color: options.color } : {}),
      state_content: ["message", "start_time"], tap_action };
  }
  const lang = hass.locale?.language || hass.language || "en";
  const day = dateTimeTemplate(lang, { weekday: "long", month: "long", day: "numeric" }, "s");
  const time = dateTimeTemplate(lang,
    { hour: "numeric", minute: "2-digit", hourCycle: useAmPm(hass.locale) ? "h12" : "h23" }, "s");
  const today = JSON.stringify(localize(hass, "ui.dialogs.more_info_control.calendar.today"));
  const tomorrow = JSON.stringify(localize(hass, "ui.dialogs.more_info_control.calendar.tomorrow"));
  return {
    type: "custom:mushroom-template-card",
    entity: entityId,
    primary: name,
    secondary: `{% set m = state_attr('${entityId}', 'message') %}`
      + `{% set st = state_attr('${entityId}', 'start_time') %}`
      + `{% if m and st %}{% set s = as_datetime(st) %}{% set d = (s.date() - now().date()).days %}`
      + `{{ m }} \u00b7 {{ ${today} if d <= 0 else (${tomorrow} if d == 1 else ${day}) }}`
      + `{% if not state_attr('${entityId}', 'all_day') %}, {{ ${time} }}{% endif %}`
      + `{% else %}${t(hass, "calendar_no_events")}{% endif %}`,
    icon,
    color: options.color
      || `{{ 'var(--state-calendar-active-color)' if is_state('${entityId}', 'on') else '' }}`,
    tap_action,
  };
}

/** Energie wie im Original nur, wenn ein Netzbezug konfiguriert ist (energy/get_prefs). */
async function hasEnergy(hass) {
  if (!hass.panels?.energy || !hass.config?.components?.includes("energy")) return false;
  const prefs = await hass.callWS({ type: "energy/get_prefs" }).catch(() => undefined);
  return prefs?.energy_sources?.some((s) => s.type === "grid" && !!s.stat_energy_from) ?? false;
}

/**
 * Zusammenfassungen wie summaryCardBuilders in home-overview-view-strategy.ts – mit den
 * eingebauten Karten home-summary / shortcut / tile. Links zeigen auf die Unterseiten dieses
 * Dashboards; Energie öffnet das HA-Energie-Dashboard.
 */
async function summaryCards(config, hass) {
  const summary = (key, path, extra = {}) => ({
    type: "home-summary", summary: key,
    tap_action: { action: "navigate", navigation_path: path }, ...extra,
  });
  const weatherEntity = resolveWeatherEntity(hass, config.weather_entity);
  const alertEntities = config.alert_entities ?? [];
  const energy = await hasEnergy(hass);
  const calendars = resolveShortcutItems(config.shortcuts)
    .filter((i) => i.type === "calendar" && hass.states[i.entity]).map((i) => i.entity);
  const colors = await calendarColors(hass, calendars);

  const builders = {
    light: () => visibleLights(hass).length ? summary("light", LIGHT_VIEW_PATH) : undefined,
    climate: () => hasClimateEntities(hass) ? summary("climate", CLIMATE_VIEW_PATH) : undefined,
    security: () => findSecurityEntities(hass).length
      ? summary("security", SECURITY_VIEW_PATH, alertEntities.length ? { alert_entities: alertEntities } : {})
      : undefined,
    media_players: () => findMediaPlayers(hass).length
      ? summary("media_players", MEDIA_PLAYERS_VIEW_PATH) : undefined,
    maintenance: () => findMaintenanceEntities(hass).length
      ? summary("maintenance", MAINTENANCE_VIEW_PATH) : undefined,
    weather: () => weatherEntity ? weatherCard(hass, weatherEntity, config) : undefined,
    energy: () => energy ? summary("energy", "/energy?historyBack=1") : undefined,
  };

  // Reparaturen, Updates, neu gefundene Geräte – nur für Admins, leer = unsichtbar
  const cards = [
    { type: "repairs", hide_empty: true,
      tap_action: { action: "navigate", navigation_path: "/config/repairs?historyBack=1" } },
    { type: "updates", hide_empty: true,
      tap_action: { action: "navigate", navigation_path: "/config/updates?historyBack=1" } },
    { type: "discovered-devices", hide_empty: true },
  ];
  for (const item of resolveShortcutItems(config.shortcuts)) {
    if (item.type === "summary") {
      if (item.hidden) continue;
      const card = builders[item.key]?.();
      if (card) cards.push(card);
    } else if (item.type === "calendar") {
      if (hass.states[item.entity]) {
        cards.push(calendarCard(hass, item.entity, { color: colors[item.entity], path: item.path }));
      }
    } else {
      cards.push({
        type: "shortcut", label: item.label, icon: item.icon, color: item.color,
        tap_action: { action: "navigate", navigation_path: item.path },
      });
    }
  }
  return cards;
}

export class HomeOverviewViewStrategy extends StrategyBase {
  // wie im Original inkl. panels (Energie-Zusammenfassung hängt am Energie-Panel)
  static registryDependencies = ["entities", "devices", "areas", "floors", "panels"];

  // shouldRegenerate aus StrategyBase: Registries, Übersetzungen (localize) sowie Sprache und
  // Zahlenformat (locale; Temperatur-Templates enthalten das Dezimaltrennzeichen).

  static async generate(config, hass) {
    const favorites = config.favorite_entities ?? [];

    // Lichter pro Raum
    const areaLights = new Map();
    for (const entry of primaryEntities(hass)) {
      if (computeDomain(entry.entity_id) !== "light") continue;
      const areaId = entityAreaId(hass, entry.entity_id);
      if (!areaId) continue;
      if (!areaLights.has(areaId)) areaLights.set(areaId, []);
      areaLights.get(areaId).push(entry.entity_id);
    }

    // Etagen in Registry-Reihenfolge (wie in HA unter Bereiche angeordnet) – getAreasFloorHierarchy
    const home = getAreasFloorHierarchy(hass);
    const floorCount = home.floors.length + (home.areas.length ? 1 : 0);
    const cards = (areaId) => areaCards(hass, hass.areas[areaId], areaLights.get(areaId) ?? [], config);

    // Geräte ohne Bereichszuweisung
    const hasOtherDevices = !config.hide_other_devices && findOtherDeviceEntities(hass).length > 0;

    const floorsSections = [];
    for (const { id, areas } of home.floors) {
      const floor = hass.floors[id];
      if (!areas.length) continue;
      floorsSections.push({ type: "grid", column_span: 3, cards: [
        { type: "heading",
          heading: floorCount > 1 ? floor.name : localize(hass, "ui.panel.lovelace.strategy.home.areas"),
          heading_style: "title",
          icon: floor.icon || floorDefaultIcon(floor) },
        ...areas.flatMap(cards),
      ]});
    }
    if (home.areas.length || hasOtherDevices) {
      const noFloor = home.floors.length === 0;
      const noOtherAreas = home.areas.length === 0;
      let heading;
      if (noFloor && noOtherAreas) heading = undefined;
      else if (noFloor) heading = localize(hass, "ui.panel.lovelace.strategy.home.areas");
      else if (noOtherAreas) heading = localize(hass, "ui.panel.lovelace.strategy.home.devices");
      else heading = localize(hass, "ui.panel.lovelace.strategy.home.other_areas");

      const devicesTile = hasOtherDevices ? [{
        type: "tile", entity: "zone.home", vertical: true,
        name: localize(hass, "ui.panel.lovelace.strategy.home.devices"),
        icon: "mdi:devices", hide_state: true,
        tap_action: { action: "navigate", navigation_path: OTHER_DEVICES_VIEW_PATH },
        grid_options: { rows: 2, columns: 4 },
      }] : [];

      floorsSections.push({ type: "grid", column_span: 3, cards: [
        ...(heading ? [{ type: "heading", heading, heading_style: "title" }] : []),
        ...home.areas.flatMap(cards),
        ...devicesTile,
      ]});
    }

    // Favoriten-Section: mit „Vorgeschlagene Entitäten" (common-controls) oder reine Kacheln (wie original)
    const favHeadingCard = {
      type: "heading", heading_style: "title",
      heading: localize(hass, "ui.panel.lovelace.strategy.home.favorites"),
      visibility: [LARGE_SCREEN], grid_options: { rows: "auto" },
    };
    const favCardSize = (id) => computeDomain(id) === "camera" ? 2 : 1;
    const favCardsSize = (ids) => ids.reduce((n, id) => n + favCardSize(id), 0);
    const maxCommonControls = Math.max(8, favCardsSize(favorites));
    // Kartenfunktion: Favoriten mit card_types, vorhergesagte Entitäten als plain favoriteCard
    const favCard = (id, isPredicted = false) =>
      isPredicted ? favoriteCard(id)
                  : withCardType(config.card_types, id, favoriteCard(id), hass, config.card_options);

    let favoritesSection = null;
    if (!config.hide_suggested_entities) {
      // Wie common-controls-section-strategy (usage_prediction/common-controls-section-strategy.ts)
      const freeSlots = maxCommonControls - favCardsSize(favorites);
      const predictionsLoaded = hass.config.components.includes("usage_prediction");

      if (favorites.length > 0 && (freeSlots <= 0 || !predictionsLoaded)) {
        // Favoriten füllen alle Slots oder Vorhersagen nicht verfügbar → nur Favoriten
        favoritesSection = { type: "grid", column_span: 3, cards: [
          favHeadingCard,
          ...mergeMultiPlayerCards(favorites.map((id) => favCard(id))),
        ]};
      } else if (predictionsLoaded) {
        // Vorhersagen abrufen und freie Slots füllen (wie computeFavoriteCardsSize / fitToLimit)
        let predicted = [];
        try {
          const result = await hass.callWS({ type: "usage_prediction/common_control" });
          const hiddenSet = new Set(favorites);
          predicted = (result.entities ?? []).filter(
            (id) => id in hass.states && !hass.entities[id]?.hidden && !hiddenSet.has(id)
          );
        } catch {}
        const fitted = [];
        let used = 0;
        for (const id of predicted) {
          const sz = favCardSize(id);
          if (used + sz > freeSlots) continue;
          fitted.push(id); used += sz;
        }
        const all = [...favorites, ...fitted];
        if (all.length) {
          favoritesSection = { type: "grid", column_span: 3, cards: [
            favHeadingCard,
            ...mergeMultiPlayerCards([
              ...favorites.map((id) => favCard(id)),
              ...fitted.map((id) => favCard(id, true)),
            ]),
          ]};
        }
        // all.length === 0 → hide_empty → favoritesSection bleibt null
      }
      // !predictionsLoaded && favorites.length === 0 → kein Abschnitt (wie original)
    } else if (favorites.length) {
      // Vorgeschlagene Entitäten deaktiviert → nur Favoriten
      favoritesSection = { type: "grid", column_span: 3, cards: [
        favHeadingCard,
        ...mergeMultiPlayerCards(favorites.map((id) => favCard(id))),
      ]};
    }

    // ── Zusammenfassungen (Sidebar auf Desktop, Section auf Mobil) und Warnungen
    const summaries = await summaryCards(config, hass);
    const summaryHeading = { type: "heading", heading_style: "title",
      heading: localize(hass, "ui.panel.lovelace.strategy.home.summaries") };
    const alertSeverityEntities = (config.alert_entities ?? [])
      .filter((a) => alertSeverity(a, hass.states[a.entity]) === "alert");
    const alertsCard = alertSeverityEntities.length
      ? {
          type: "home-summary", summary: "alerts", alert_entities: alertSeverityEntities,
          tap_action: { action: "navigate", navigation_path: SECURITY_VIEW_PATH },
          visibility: [{ condition: "or", conditions: alertSeverityEntities.map((a) => ({
            condition: "and", conditions: alertCard(hass, a).visibility })) }],
        }
      : null;
    const mobileAlertsSection = alertsCard
      ? { type: "grid", column_span: 3, visibility: [SMALL_SCREEN],
          cards: [{ ...alertsCard, grid_options: { columns: 6 } }] }
      : null;
    // Original: alle Zusammenfassungen halbe Breite (mobil) bzw. volle Seitenleiste. Eine andere
    // Wetterkarte (weather_card) braucht mobil die volle Breite; eigene grid_options aus dem
    // Karteneditor (weather_card_options) gehen vor.
    // (Kalender-Einträge als Mushroom-Template-Card sind Kacheln wie die übrigen.)
    const ORIGINAL_SUMMARY_TYPES = new Set(["home-summary", "shortcut", "tile", "repairs", "updates",
      "discovered-devices", "custom:mushroom-template-card"]);
    const sized = (c, columns) => ({ ...c, grid_options: c.grid_options
      ?? { columns: columns === 6 && !ORIGINAL_SUMMARY_TYPES.has(c.type) ? 12 : columns } });
    const mobileSummarySection = summaries.length
      ? { type: "grid", column_span: 3, visibility: [SMALL_SCREEN], cards: [
          summaryHeading, ...summaries.map((c) => sized(c, 6)) ] }
      : null;
    const sidebarSection = summaries.length || alertsCard
      ? { type: "grid", cards: [
          { ...summaryHeading, grid_options: { rows: "auto" } },
          ...(alertsCard ? [{ ...alertsCard, grid_options: { columns: 12 } }] : []),
          ...summaries.map((c) => sized(c, 12)) ] }
      : null;

    return {
      type: "sections",
      max_columns: 3,
      ...(config.hide_welcome_message ? {} : {
        header: {
          layout: "responsive",
          card: {
            type: "markdown",
            text_only: true,
            // Tageszeit im Template statt beim Generieren → bleibt aktuell ohne Neugenerierung
            // ohne Komma, wie „Willkommen {user}“ im Original
            // Texte in der Sprache des Benutzers; tagsüber HAs „Willkommen {user}“
            content: "## {% set h = now().hour %}"
              + `{% if h < 11 %}${t(hass, "greeting_morning", { user: "{{ user }}" })}`
              + `{% elif h < 17 %}${localize(hass, "ui.panel.lovelace.strategy.home.welcome_user", { user: "{{ user }}" })}`
              + `{% else %}${t(hass, "greeting_evening", { user: "{{ user }}" })}{% endif %}`,
          },
        },
      }),
      sections: [mobileAlertsSection, favoritesSection, mobileSummarySection,
                 ...customSections(config.custom_sections), ...floorsSections]
        .filter(Boolean),
      ...(sidebarSection
        ? { sidebar: { sections: [sidebarSection], visibility: [LARGE_SCREEN] } }
        : {}),
    };
  }
}