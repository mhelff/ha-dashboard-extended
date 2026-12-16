/**
 * Gemeinsame Helfer der Area-Overview-Strategies.
 * Reine Funktionen auf `hass` – ohne DOM, daher auch unter Node testbar.
 */

/**
 * Basisklasse der Strategy-Elemente (laut Doku: custom element mit statischem generate()).
 *
 * shouldRegenerate wie checkStrategyShouldRegenerate (strategies/get-strategy.ts): neu erzeugen,
 * wenn sich eine Registry aus registryDependencies ändert, zusätzlich aber auch, wenn sich
 * localize oder locale ändern. Beim ersten Erzeugen sind die Übersetzungen oft noch nicht
 * geladen; ohne Neuaufbau blieben dann die Ersatztexte stehen (z. B. Ansichtstitel).
 */
const DEFAULT_REGISTRY_DEPENDENCIES = ["entities", "devices", "areas", "floors"];

export class StrategyBase extends (globalThis.HTMLElement ?? class {}) {
  static shouldRegenerate(_config, oldHass, newHass) {
    return (this.registryDependencies ?? DEFAULT_REGISTRY_DEPENDENCIES)
      .some((key) => oldHass[key] !== newHass[key])
      || oldHass.localize !== newHass.localize
      || oldHass.locale !== newHass.locale;
  }
}

/** HA-Text über hass.localize mit englischem Originaltext als Ersatz (siehe i18n.js). */
const V = new URL(import.meta.url).search;
export const { localize } = await import(new URL(`./i18n.js${V}`, import.meta.url));

export const computeDomain = (entityId) => entityId.split(".")[0];

/** Pfade der festen Ansichten des Dashboards (zentral, damit Raumpfade nicht kollidieren). */
export const VIEW_PATHS = {
  home: "home",
  light: "light",
  climate: "climate",
  security: "security",
  maintenance: "maintenance",
  mediaPlayers: "media-players",
  otherDevices: "other-devices",
};

const RESERVED_VIEW_PATHS = new Set(Object.values(VIEW_PATHS));

/**
 * Pfad der Raum-Unterseite: die area_id, außer sie ist schon als Pfad einer festen Ansicht
 * vergeben (z. B. ein Bereich mit area_id „climate“) – dann „area-<area_id>“.
 * Bestehende Raum-Links bleiben dadurch unverändert.
 */
export function areaViewPath(areaId) {
  return RESERVED_VIEW_PATHS.has(areaId) ? `area-${areaId}` : areaId;
}

/** Bereich einer Entität: Entitäts-Bereich überschreibt Geräte-Bereich. */
export function entityAreaId(hass, entityId) {
  const entry = hass.entities?.[entityId];
  if (!entry) return null;
  if (entry.area_id) return entry.area_id;
  return (entry.device_id && hass.devices?.[entry.device_id]?.area_id) || null;
}

const toSet = (v) => (v === undefined ? undefined : new Set(Array.isArray(v) ? v : [v]));

/**
 * generateEntityFilter (common/entity/entity_filter.ts): domain, device_class (fehlend = „none“),
 * entity_category (fehlend = „none“); versteckte Entitäten und Entitäten ohne Zustand fallen raus.
 */
export function entityFilter(hass, filter) {
  const domains = toSet(filter.domain);
  const deviceClasses = toSet(filter.device_class);
  const categories = toSet(filter.entity_category);
  return (entityId) => {
    const stateObj = hass.states[entityId];
    if (!stateObj) return false;
    if (domains && !domains.has(computeDomain(entityId))) return false;
    if (deviceClasses && !deviceClasses.has(stateObj.attributes?.device_class || "none")) return false;
    const entry = hass.entities?.[entityId];
    if (entry?.hidden) return false;
    if (categories && !categories.has(entry?.entity_category || "none")) return false;
    return true;
  };
}

/** findFilteredEntities: Reihenfolge nach Filter, dann nach Zustand, ohne Doppelte. */
export function findFilteredEntities(hass, filters) {
  const ids = Object.keys(hass.states);
  const seen = new Set();
  const result = [];
  for (const matches of filters.map((f) => entityFilter(hass, f))) {
    for (const id of ids) {
      if (!seen.has(id) && matches(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  return result;
}

/** Sichtbare, primäre Registry-Einträge (nicht versteckt, keine Konfig-/Diagnose-Entität). */
export function primaryEntities(hass) {
  return Object.values(hass.entities ?? {}).filter(
    (e) => !e.hidden && !e.entity_category
  );
}

/** getAreasFloorHierarchy (common/areas/areas-floor-hierarchy.ts): Etagen in Registry-Reihenfolge. */
export function getAreasFloorHierarchy(hass) {
  const floorAreas = new Map();
  const unassigned = [];
  for (const area of Object.values(hass.areas ?? {})) {
    if (area.floor_id) {
      if (!floorAreas.has(area.floor_id)) floorAreas.set(area.floor_id, []);
      floorAreas.get(area.floor_id).push(area.area_id);
    } else unassigned.push(area.area_id);
  }
  return {
    floors: Object.values(hass.floors ?? {}).map((floor) => ({
      id: floor.floor_id,
      areas: floorAreas.get(floor.floor_id) ?? [],
    })),
    areas: unassigned,
  };
}

/** Floor-Icon wie floorDefaultIcon() in components/ha-floor-icon.ts */
export function floorDefaultIcon(floor) {
  switch (floor.level) {
    case 0:  return "mdi:home-floor-0";
    case 1:  return "mdi:home-floor-1";
    case 2:  return "mdi:home-floor-2";
    case 3:  return "mdi:home-floor-3";
    case -1: return "mdi:home-floor-negative-1";
  }
  return "mdi:home";
}

/** helpers/favorite-cards.ts: Tile mit Bereichsname, Kamera als Bild (doppelte Breite). */
export function favoriteCard(entityId) {
  if (computeDomain(entityId) === "camera") {
    return { type: "picture-entity", entity: entityId, show_name: false, show_state: false,
             grid_options: { columns: 6, rows: 2 } };
  }
  return { type: "tile", entity: entityId,
           state_content: ["state", "area_name"], show_entity_picture: true };
}

const supportsFeature = (stateObj, feature) =>
  ((stateObj?.attributes?.supported_features ?? 0) & feature) !== 0;

const BRIGHTNESS_COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww", "color_temp", "brightness", "white"];

/**
 * Erste passende Tile-Funktion wie in computeAreaTileCardConfig – nur wenn die Entität sie
 * unterstützt (card-features/hui-*-card-feature.ts: supports…CardFeatureFromState).
 */
const TILE_FEATURE_CHECKS = [
  ["light-brightness", (d, s) => d === "light" &&
    (s.attributes?.supported_color_modes ?? []).some((m) => BRIGHTNESS_COLOR_MODES.includes(m))],
  ["cover-open-close", (d, s) => d === "cover" && (supportsFeature(s, 1) || supportsFeature(s, 2))],
  ["target-temperature", (d, s) => (d === "climate" && (supportsFeature(s, 1) || supportsFeature(s, 2))) ||
    (d === "water_heater" && supportsFeature(s, 1))],
  ["fan-speed", (d, s) => d === "fan" && supportsFeature(s, 1)],
  ["alarm-modes", (d) => d === "alarm_control_panel"],
  ["lock-commands", (d) => d === "lock"],
];

/** computeAreaTileCardConfig(hass, includeFeature): Kamera als Bild, sonst Tile (optional mit Funktion).
 * Für extended_window_status binary_sensors: aggregierten Sensor (translation_key: extended_window_status)
 * als Entity verwenden – dessen State enthält den erweiterten Status (Übersetzungen liefert die Integration).
 * Gilt für Einzel- und MehrflügelFenster gleichermaßen.
 * Rückgabe ist stets ein einelementiges Array; flatMap-Caller bleiben unverändert.
 */
export function areaTileCards(hass, entityId, includeFeature = true) {
  const domain = computeDomain(entityId);
  if (domain === "camera") {
    return [{ type: "picture-entity", entity: entityId, show_state: false, show_name: false,
              grid_options: { columns: 6, rows: 2 } }];
  }
  const stateObj = hass.states[entityId];
  const feature = includeFeature && stateObj &&
    TILE_FEATURE_CHECKS.find(([, supports]) => supports(domain, stateObj))?.[0];

  if (domain === "binary_sensor" && hass.entities[entityId]?.platform === "extended_window_status") {
    const deviceId = hass.entities[entityId]?.device_id;
    const bsName = hass.states[entityId]?.attributes?.friendly_name ?? "";

    // Aggregierten extended_window_status-Sensor für dieses Gerät suchen (Zeile 2 = erweiterter Status)
    const extEntry = deviceId
      ? Object.entries(hass.entities).find(
          ([id, e]) => id.startsWith("sensor.") && e.device_id === deviceId
            && e.platform === "extended_window_status" && e.translation_key === "extended_window_status"
        )
      : null;

    if (extEntry) {
      const [extSensorId] = extEntry;
      return [{ type: "tile", entity: extSensorId, name: bsName,
                ...(feature ? { features: [{ type: feature }] } : {}) }];
    }

    // Fallback (kein aggregierter Sensor): binary_sensor mit window_status
    return [{ type: "tile", entity: entityId, state_content: "window_status",
              ...(feature ? { features: [{ type: feature }] } : {}) }];
  }

  return [{ type: "tile", entity: entityId,
            ...(feature ? { features: [{ type: feature }] } : {}) }];
}

/** computeAreaTileCardConfig(hass, includeFeature): Einzelkarte – delegiert an areaTileCards()[0].
 * Für Spread-Muster ({ ...areaTileCard(hass, id), features: [...] }) verwenden. */
export function areaTileCard(hass, entityId, includeFeature = true) {
  return areaTileCards(hass, entityId, includeFeature)[0];
}

/** numberFormatToLocale (common/number/format_number.ts): Zahlenformat aus Profil-Einstellung. */
export function numberFormatToLocale(locale) {
  switch (locale?.number_format) {
    case "comma_decimal": return ["en-US", "en"];
    case "decimal_comma": return ["de", "es", "it"];
    case "space_comma": return ["fr", "sv", "cs"];
    case "quote_decimal": return ["de-CH"];
    case "system": return undefined;
    case "none": return "en-US";
    default: return locale?.language;
  }
}

/** blankBeforeUnit / blankBeforePercent (common/translations): Leerzeichen vor der Einheit. */
export function blankBeforeUnit(hass, unit) {
  if (unit === "\u00b0") return "";
  if (unit === "%") {
    return ["cs", "de", "fi", "fr", "sk", "sv"].includes(hass.locale?.language) ? "\u00a0" : "";
  }
  return "\u00a0";
}

/** Dezimaltrennzeichen für Sprache/Region des Benutzers (wie formatNumber im Frontend). */
export function decimalSeparator(hass) {
  const parts = new Intl.NumberFormat(numberFormatToLocale(hass.locale)).formatToParts(1.5);
  return parts.find((p) => p.type === "decimal")?.value ?? ".";
}

/**
 * Jinja-Ausdruck, der einen Sensorzustand wie hass.formatEntityState formatiert:
 * Anzeigegenauigkeit der Entität, kaufmännisch gerundet (wie Intl.NumberFormat),
 * Dezimaltrennzeichen aus Sprache/Region, Einheit mit geschütztem Leerzeichen
 * (blankBeforeUnit: kein Leerzeichen vor „°“). Nicht-numerische Zustände bleiben leer.
 */
export function formattedStateTemplate(hass, entityId) {
  const precision = hass.entities?.[entityId]?.display_precision;
  const unit = hass.states[entityId]?.attributes?.unit_of_measurement ?? "";
  const suffix = unit ? `${blankBeforeUnit(hass, unit)}${unit}` : "";
  const dec = decimalSeparator(hass);
  const number = precision != null
    // +/-1e-9: Python rundet 21.95 binär auf 21.9, das Frontend dezimal auf 22.0
    ? `('%.${precision}f' | format(x + (1e-9 if x >= 0 else -1e-9)))`
    : "v";
  return `{% set v = states('${entityId}') %}{% if v | is_number %}{% set x = v | float %}`
    + `{{ ${number} | replace('.', '${dec}') }}${suffix}{% endif %}`;
}

/**
 * Name der Entität ohne Gerätename (wie hass.formatEntityName(stateObj, { type: "entity" })),
 * z. B. „Müllabfuhr“ statt „Waste Collection Schedule Müllabfuhr“. Hat die Entität keinen
 * eigenen Namen, der Gerätename; zuletzt der Anzeigename.
 */
export function entityName(hass, entityId) {
  const st = hass.states?.[entityId];
  const part = (type) => {
    try { return (st && hass.formatEntityName?.(st, { type })) || ""; } catch { return ""; }
  };
  const deviceId = hass.entities?.[entityId]?.device_id;
  const device = deviceId ? hass.devices?.[deviceId] : undefined;
  return part("entity") || hass.entities?.[entityId]?.name || part("device")
    || device?.name_by_user || device?.name || st?.attributes?.friendly_name || entityId;
}

/** computeCssColor (common/color/compute-color.ts): Themenfarbe → var(--<name>-color). */
const THEME_COLORS = new Set(["primary", "accent", "red", "pink", "purple", "deep-purple", "indigo",
  "blue", "light-blue", "cyan", "teal", "green", "light-green", "lime", "yellow", "amber", "orange",
  "deep-orange", "brown", "light-grey", "grey", "dark-grey", "blue-grey", "black", "white",
  "primary-text", "secondary-text", "disabled"]);
export const computeCssColor = (color) => (THEME_COLORS.has(color) ? `var(--${color}-color)` : color);

/**
 * Farben der Kalender aus ihren Einstellungen (Kalender → Kalender bearbeiten → Farbe,
 * Registry-Option calendar.color wie getCalendars in data/calendar.ts), als CSS-Farbe.
 * { entity_id: color } – ohne eigene Farbe kein Eintrag.
 */
export async function calendarColors(hass, entityIds) {
  if (!entityIds.length || !hass.callWS) return {};
  const entries = await hass.callWS({ type: "config/entity_registry/get_entries", entity_ids: entityIds })
    .catch(() => ({}));
  return Object.fromEntries(Object.entries(entries ?? {})
    .map(([id, e]) => [id, e?.options?.calendar?.color])
    .filter(([, c]) => typeof c === "string" && c)
    .map(([id, c]) => [id, computeCssColor(c)]));
}

/** useAmPm (common/datetime/use_am_pm.ts): 12-Stunden-Format laut Profil bzw. Sprache. */
export function useAmPm(locale) {
  const tf = locale?.time_format;
  if (!tf || tf === "language" || tf === "system") {
    const lang = tf === "system" ? undefined : locale?.language;
    return !!new Intl.DateTimeFormat(lang, { hour: "numeric" }).resolvedOptions().hour12;
  }
  return tf === "12";
}

/**
 * Jinja-Ausdruck, der das datetime in der Variablen v wie Intl.DateTimeFormat(lang, opts)
 * formatiert (Teile weekday, day, month, hour, minute, dayPeriod). Namen von Wochentagen,
 * Monaten und AM/PM werden beim Erzeugen in der Sprache des Benutzers eingesetzt.
 */
export function dateTimeTemplate(lang, opts, v) {
  const fmt = new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" });
  const at = (y, m, d, h) => new Date(Date.UTC(y, m, d, h, 5));
  const sample = at(2024, 0, 1, 9);  // Montag, 1. Januar, 09:05
  const part = (type, date) => fmt.formatToParts(date).find((p) => p.type === type)?.value ?? "";
  const names = (type, dates) => JSON.stringify(dates.map((d) => part(type, d)));
  const num = (expr, type) => (part(type, sample).length === 2
    ? `("%02d" | format(${expr}))` : `(${expr} | string)`);
  const cycle = fmt.resolvedOptions().hourCycle;
  const hour = cycle === "h12" ? `((${v}.hour + 11) % 12 + 1)`
    : cycle === "h11" ? `(${v}.hour % 12)` : `${v}.hour`;
  return fmt.formatToParts(sample).map((p) => {
    switch (p.type) {
      case "weekday":
        return `${names("weekday", [0, 1, 2, 3, 4, 5, 6].map((i) => at(2024, 0, 1 + i, 9)))}[${v}.weekday()]`;
      case "month":
        return /^\d+$/.test(p.value) ? num(`${v}.month`, "month")
          : `${names("month", [...Array(12).keys()].map((m) => at(2024, m, 15, 9)))}[${v}.month - 1]`;
      case "day": return num(`${v}.day`, "day");
      case "hour": return num(hour, "hour");
      case "minute": return `("%02d" | format(${v}.minute))`;
      case "dayPeriod":
        return `(${JSON.stringify(p.value)} if ${v}.hour < 12 else ${JSON.stringify(part("dayPeriod", at(2024, 0, 1, 21)))})`;
      default: return JSON.stringify(p.value);
    }
  }).join(" ~ ");
}

/**
 * Vorlagen für Karten, die ihre Art über Optionen statt über den Typ wählen (Bubble Card:
 * card_type/button_type). Schlüssel = Wert in card_types, z. B. "custom:bubble-card#cover".
 */
export const CARD_PRESETS = {
  "custom:bubble-card#button-switch":
    { type: "custom:bubble-card", card_type: "button", button_type: "switch", show_state: true },
  "custom:bubble-card#button-slider":
    { type: "custom:bubble-card", card_type: "button", button_type: "slider", show_state: true },
  "custom:bubble-card#button-state":
    { type: "custom:bubble-card", card_type: "button", button_type: "state", show_state: true },
  "custom:bubble-card#media-player": { type: "custom:bubble-card", card_type: "media-player" },
  "custom:bubble-card#cover": { type: "custom:bubble-card", card_type: "cover" },
  "custom:bubble-card#climate": { type: "custom:bubble-card", card_type: "climate" },
  "custom:bubble-card#select": { type: "custom:bubble-card", card_type: "select" },
};

/**
 * Karten für mehrere Mediaplayer (Gruppen, Warteschlange, Lautstärken): je Raum eine Karte mit
 * allen Playern des Raums statt einer Karte je Player. onlyPlatform: nur Player dieser Integration.
 */
export const MULTI_PLAYER_CARDS = {
  "custom:maxi-media-player": {},
  "custom:sonos-card": { onlyPlatform: "sonos" },
};

/** Karten, die die Strategien für einzelne Entitäten erzeugen (wie im Original). */
const ENTITY_CARD_TYPES = new Set(["tile", "media-control", "picture-entity"]);

/** Schlüssel, die je Entität gesetzt werden und nie aus card_options kommen. */
export const CARD_ENTITY_KEYS = new Set(["type", "entity", "entities", "entityId", "area"]);

/**
 * Grundeinstellungen aus dem Editor (card_options[domain] = { type, …geänderte Optionen }) auf
 * eine Karte anwenden – nur, wenn die Karte den Typ hat, für den sie eingestellt wurden
 * (fällt eine eigene Karte auf das Original zurück, bleiben ihre Optionen weg).
 */
export function withCardOptions(card, options) {
  if (!options || options.type !== card.type) return card;
  const extra = Object.fromEntries(Object.entries(options).filter(([k]) => !CARD_ENTITY_KEYS.has(k)));
  return { ...card, ...extra };
}

/**
 * Karte für eine Entität: der unter card_types für ihren Typ gewählte Kartentyp, sonst die Karte
 * des Originals, jeweils mit den Grundeinstellungen aus card_options.
 */
export function withCardType(cardTypes, entityId, original, hass, cardOptions) {
  return withCardOptions(chooseCard(cardTypes, entityId, original, hass),
    cardOptions?.[computeDomain(entityId)]);
}

/** Gewählter Kartentyp; nicht (mehr) installierte eigene Karten fallen auf das Original zurück. */
function chooseCard(cardTypes, entityId, original, hass) {
  const choice = cardTypes?.[computeDomain(entityId)];
  if (!choice || choice === original.type) return original;
  const multi = MULTI_PLAYER_CARDS[choice];
  if (multi) {
    if (multi.onlyPlatform && hass && hass.entities?.[entityId]?.platform !== multi.onlyPlatform) {
      return original;
    }
    if (globalThis.customElements && !globalThis.customElements.get(choice.slice(7))) return original;
    return { type: choice, entityId, entities: [entityId] };
  }
  const preset = CARD_PRESETS[choice];
  const type = preset?.type ?? choice;
  // Karte mit getEntitySuggestion (window.customCards, wie HA generateCardSuggestions):
  // deren erster Vorschlag für genau diese Entität; ohne Vorschlag passt sie nicht → Original
  const entry = !preset && hass && type.startsWith("custom:")
    ? globalThis.window?.customCards?.find((c) => `custom:${c.type}` === type) : undefined;
  if (typeof entry?.getEntitySuggestion === "function") {
    try {
      const s = entry.getEntitySuggestion(hass, entityId);
      const config = (Array.isArray(s) ? s : s ? [s] : []).find((x) => x?.config?.type === type)?.config;
      if (config) return config;
    } catch {
      // Fehler der Karte → Original
    }
    return original;
  }
  if (type.startsWith("custom:") && globalThis.customElements &&
      !globalThis.customElements.get(type.slice(7))) {
    return original;
  }
  return preset ? { ...preset, entity: entityId } : { type, entity: entityId };
}

/**
 * Mehrere direkt aufeinander folgenden Karten desselben Mehrfach-Player-Typs (= Player eines
 * Raums unter seiner Überschrift) zu einer Karte zusammenfassen.
 */
export function mergeMultiPlayerCards(cards) {
  const result = [];
  for (const card of cards) {
    const prev = result[result.length - 1];
    if (MULTI_PLAYER_CARDS[card.type] && prev?.type === card.type && Array.isArray(prev.entities)) {
      result[result.length - 1] = { ...prev, entities: [...prev.entities, ...card.entities] };
    } else {
      result.push(card);
    }
  }
  return result;
}

/** Kartentypen auf alle Entitätskarten der Sections einer Ansicht anwenden. */
export function applyCardTypes(view, cardTypes, hass, cardOptions) {
  const any = (o) => o && Object.keys(o).length;
  if ((!any(cardTypes) && !any(cardOptions)) || !view.sections) return view;
  return {
    ...view,
    sections: view.sections.map((section) => ({
      ...section,
      cards: section.cards && mergeMultiPlayerCards(section.cards.map((card) =>
        card.entity && ENTITY_CARD_TYPES.has(card.type)
          ? withCardType(cardTypes, card.entity, card, hass, cardOptions) : card)),
    })),
  };
}
