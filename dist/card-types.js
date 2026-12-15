/**
 * Kartentypen je Entitätstyp (Domain)
 *
 * Konfiguration: card_types: { light: "custom:mushroom-light-card", climate: "thermostat", … }
 * Ohne Eintrag bleibt die Karte des Originals (Tile, media-control, …); angewendet wird das in
 * strategy-helpers.js (withCardType/applyCardTypes). Dieses Modul lädt nur der Editor.
 *
 * Welche Karten zu welchem Typ passen, ermittelt der Editor zur Laufzeit:
 *  - eingebaute HA-Karten: Zuordnung aus dem Source (getStubConfig/includeDomains bzw. generisch)
 *  - installierte eigene Karten (window.customCards): ihre getStubConfig() wird mit einem
 *    hass aufgerufen, das nur Entitäten EINES Typs enthält. Wählt die Karte daraus eine
 *    Entität, passt sie zu diesem Typ.
 */

/** Eingebaute Karten mit einer einzelnen Entität (* = jeder Typ). */
export const BUILTIN_CARDS = {
  tile: "*",
  entity: "*",
  button: "*",
  light: ["light"],
  thermostat: ["climate"],
  humidifier: ["humidifier"],
  "media-control": ["media_player"],
  "alarm-panel": ["alarm_control_panel"],
  "picture-entity": ["camera", "image", "person"],
  sensor: ["counter", "input_number", "number", "sensor"],
  gauge: ["counter", "input_number", "number", "sensor"],
  "weather-forecast": ["weather"],
  statistic: ["sensor"],
  "plant-status": ["plant"],
  "todo-list": ["todo"],
};

const computeDomain = (entityId) => entityId.split(".")[0];

const V = new URL(import.meta.url).search;
const { t, localize } = await import(new URL(`./i18n.js${V}`, import.meta.url));

/**
 * Bubble Card (custom:bubble-card) hat keine getStubConfig für einzelne Typen, sondern wählt
 * die Art über card_type/button_type. Zuordnung aus dem installierten bubble-card.js:
 * Schieberegler unterstützt light, media_player, cover, input_number, number, fan, climate.
 */
export const BUBBLE_PRESETS = [
  ["custom:bubble-card#button-switch", "bubble_button_switch",
    ["light", "switch", "fan", "input_boolean", "automation", "siren", "humidifier"]],
  ["custom:bubble-card#button-slider", "bubble_button_slider",
    ["light", "media_player", "cover", "input_number", "number", "fan", "climate"]],
  ["custom:bubble-card#button-state", "bubble_button_state", "*"],
  ["custom:bubble-card#media-player", "bubble_media_player", ["media_player"]],
  ["custom:bubble-card#cover", "bubble_cover", ["cover"]],
  ["custom:bubble-card#climate", "bubble_climate", ["climate"]],
  ["custom:bubble-card#select", "bubble_select", ["select", "input_select"]],
];

/** Mehrfach-Player-Karten: eine Karte je Raum (Zusammenfassen in strategy-helpers.js). */
export const MULTI_PLAYER_PRESETS = [
  ["custom:maxi-media-player", null],
  ["custom:sonos-card", "sonos"],
];

/**
 * Passt eine eigene Karte zu einem Typ? 1. getEntitySuggestion() aus window.customCards (wie HA
 * generateCardSuggestions, card-suggestions/index.ts) für eine Entität dieses Typs,
 * 2. ältere Karten: getStubConfig() mit einem hass, das nur Entitäten dieses Typs enthält.
 */
async function customCardSupports(hass, card, cls, domain, ids) {
  if (typeof card.getEntitySuggestion === "function") {
    for (const id of ids.slice(0, 5)) {
      try {
        const s = card.getEntitySuggestion(hass, id);
        const list = Array.isArray(s) ? s : s ? [s] : [];
        if (list.some((x) => x?.config)) return true;
      } catch {
        // Fehler der Karte → wie in HA ignorieren
      }
    }
    return false;
  }
  if (!cls?.getStubConfig) return false;
  const states = Object.fromEntries(ids.map((id) => [id, hass.states[id]]));
  try {
    const stub = await Promise.race([
      Promise.resolve(cls.getStubConfig({ ...hass, states }, ids, ids)),
      new Promise((resolve) => setTimeout(() => resolve(undefined), 500)),
    ]);
    return typeof stub?.entity === "string" && computeDomain(stub.entity) === domain;
  } catch {
    return false; // Karte kann ohne passende Entität keine Beispielkonfiguration bauen
  }
}

/** Passende Karten je Typ ermitteln (nur im Browser, im Editor). */
export async function detectCardsByDomain(hass, domains) {
  const result = Object.fromEntries(domains.map((d) => [d, []]));
  for (const [type, supported] of Object.entries(BUILTIN_CARDS)) {
    for (const d of domains) {
      if (supported === "*" || supported.includes(d)) {
        result[d].push({ type, name: builtinName(hass, type) });
      }
    }
  }
  if (globalThis.customElements?.get("bubble-card")) {
    for (const [type, nameKey, supported] of BUBBLE_PRESETS) {
      for (const d of domains) {
        if (supported === "*" || supported.includes(d)) result[d].push({ type, name: t(hass, nameKey) });
      }
    }
  }
  const idsByDomain = Object.fromEntries(domains.map((d) =>
    [d, Object.keys(hass.states).filter((id) => computeDomain(id) === d)]));
  if (result.media_player) {
    for (const [type, platform] of MULTI_PLAYER_PRESETS) {
      if (!customElements.get(type.slice(7))) continue;
      // Name, unter dem sich die Karte selbst registriert (window.customCards), sonst der Typ
      const name = globalThis.window?.customCards?.find((c) => `custom:${c.type}` === type)?.name
        || type.slice(7);
      if (platform && !idsByDomain.media_player.some((id) => hass.entities?.[id]?.platform === platform)) {
        continue;
      }
      result.media_player.push({ type, name: t(hass, "one_card_per_area", { card: name }), preset: true });
    }
  }
  for (const card of globalThis.window?.customCards ?? []) {
    const cls = customElements.get(card.type);
    const type = `custom:${card.type}`;
    for (const d of domains) {
      const ids = idsByDomain[d];
      if (!ids.length || result[d].some((c) => c.type === type)) continue;
      if (await customCardSupports(hass, card, cls, d, ids)) {
        result[d].push({ type, name: card.name || card.type });
      }
    }
  }
  return result;
}

/**
 * Installierte Karten für Bereiche (nur im Browser, im Editor). Für Bereiche gibt es keine
 * Vorschlags-API wie getEntitySuggestion; eine Karte gilt als Bereichskarte, wenn ihr
 * getStubConfig(hass) einen vorhandenen Bereich in `area` einträgt (z. B. Area Card Plus).
 * Die eingebaute Bereichskarte (`area`) ist immer der Standard und nicht Teil der Liste.
 */
export async function detectAreaCards(hass) {
  const ids = Object.keys(hass.states);
  const result = [];
  for (const card of globalThis.window?.customCards ?? []) {
    const cls = customElements.get(card.type);
    if (typeof cls?.getStubConfig !== "function") continue;
    try {
      const stub = await Promise.race([
        Promise.resolve(cls.getStubConfig(hass, ids, ids)),
        new Promise((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (stub && typeof stub.area === "string" && hass.areas?.[stub.area]) {
        result.push({ type: `custom:${card.type}`, name: card.name || card.type });
      }
    } catch { /* Karte ohne passende Beispielkonfiguration */ }
  }
  return result;
}

export function builtinName(hass, type) {
  // Schlüssel mit Bindestrich wie im HA-Frontend (z. B. editor.card.media-control.name)
  const key = `ui.panel.lovelace.editor.card.${type}.name`;
  return localize(hass, key) ?? type;
}
