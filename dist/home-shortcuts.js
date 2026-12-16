/**
 * Zusammenfassungen / Verknüpfungen der Übersicht
 * (1:1 nach src/data/home_shortcuts.ts und
 *  src/panels/lovelace/strategies/home/helpers/home-summaries.ts, HA-Frontend dev-Branch)
 *
 * Konfiguration wie HomeFrontendSystemData.shortcuts:
 *   - { type: "summary", key: "light", hidden?: true }
 *   - { type: "custom", path: "/dashboard-musik", label?, icon?, color? }
 * Erweiterung:
 *   - { type: "calendar", entity: "calendar.muell", path? }   Kalender mit seinem nächsten
 *     Termin; path = Ziel beim Tippen (Standard: Termine des Kalenders)
 */

const V = new URL(import.meta.url).search;
const { localize } = await import(new URL(`./i18n.js${V}`, import.meta.url));

/** DEFAULT_SUMMARY_KEYS (1:1) – fehlende werden in dieser Reihenfolge angehängt. */
export const DEFAULT_SUMMARY_KEYS = [
  "light", "climate", "security", "media_players", "maintenance", "weather", "energy",
];

/** resolveShortcutItems: unbekannte/doppelte Summary-Keys raus, fehlende Defaults anhängen. */
export function resolveShortcutItems(saved) {
  const result = [];
  const seen = new Set();
  for (const item of saved ?? []) {
    if (item.type === "summary") {
      if (!DEFAULT_SUMMARY_KEYS.includes(item.key) || seen.has(item.key)) continue;
      seen.add(item.key);
    }
    result.push(item);
  }
  for (const key of DEFAULT_SUMMARY_KEYS) {
    if (!seen.has(key)) result.push({ type: "summary", key });
  }
  return result;
}

/** HOME_SUMMARIES_ICONS / _COLORS; Wetter hat (wie im Editor des Originals) eigene Werte. */
export const SUMMARY_META = {
  light: { icon: "mdi:lamps", color: "amber" },
  climate: { icon: "mdi:home-thermometer", color: "deep-orange" },
  security: { icon: "mdi:security", color: "blue-grey" },
  media_players: { icon: "mdi:multimedia", color: "blue" },
  maintenance: { icon: "mdi:wrench", color: "grey" },
  weather: { icon: "mdi:weather-partly-cloudy", color: "teal" },
  energy: { icon: "mdi:lightning-bolt", color: "amber" },
};

/** Standardsymbol eines Kalender-Eintrags (Erweiterung); die Farbe kommt aus dem Kalender. */
export const CALENDAR_META = { icon: "mdi:calendar" };


/** getSummaryLabel: panel.<key> für Licht/Klima/Sicherheit/Wartung, sonst summary_list.<key>. */
export function summaryLabel(hass, key) {
  const k = ["light", "climate", "security", "maintenance"].includes(key)
    ? `panel.${key}`
    : `ui.panel.lovelace.strategy.home.summary_list.${key}`;
  return localize(hass, k) ?? key;
}

/** Beschriftung/Symbol eines Navigationspfads aus hass.panels (wie NavigationPathInfoController). */
export function navigationPathInfo(hass, path) {
  const urlPath = (path ?? "").replace(/^\//, "").split(/[/?#]/)[0];
  const panel = hass.panels?.[urlPath];
  if (!panel) return { label: path, icon: "mdi:link" };
  const label = panel.title && hass.localize?.(`panel.${panel.title}`) || panel.title || path;
  return { label, icon: panel.icon || "mdi:link" };
}
