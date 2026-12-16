// Tests der Strategies als reine Funktionen (node --test)
import { test } from "node:test";
import assert from "node:assert/strict";

const { DashboardExtendedStrategy, VIEW_TYPES } = await import("../dist/dashboard-extended-strategy.js");
const { HomeOverviewViewStrategy, resolveWeatherEntity, calendarCard } = await import("../dist/home-overview-view.js");
const { HomeAreaViewStrategy } = await import("../dist/home-area-view.js");
const { LightViewStrategy, visibleLights } = await import("../dist/light-view.js");
const { SecurityViewStrategy, findSecurityEntities, alertSeverity } =
  await import("../dist/security-view.js");
const { ClimateViewStrategy, hasClimateEntities } = await import("../dist/climate-view.js");
const { MediaPlayersViewStrategy } = await import("../dist/media-players-view.js");
const { resolveShortcutItems, SUMMARY_META } = await import("../dist/home-shortcuts.js");
const { formattedStateTemplate, decimalSeparator, withCardType, applyCardTypes, areaTileCards,
        dateTimeTemplate, useAmPm, entityName } =
  await import("../dist/strategy-helpers.js");
const { BUILTIN_CARDS, BUBBLE_PRESETS } = await import("../dist/card-types.js");
const { batteryNotesCard, isBatteryNotesSensor } = await import("../dist/maintenance-view.js");
const { MaintenanceViewStrategy, findMaintenanceEntities, filterLowBatteryEntities,
        filterProblemEntities, filterUnavailableBatteryEntities } =
  await import("../dist/maintenance-view.js");

/** Kleines Test-Haus: OG/EG, Bereich ohne Etage, Licht ohne Bereich, verstecktes Licht. */
function mockHass() {
  const st = (state, attributes = {}) => ({ state, attributes });
  return {
    localize: (key) => key, // keine Übersetzungen → deutsche Fallbacks
    config: { components: ["logbook"] },
    floors: {
      eg: { floor_id: "eg", name: "EG", level: 1 },
      og: { floor_id: "og", name: "OG", level: 2, icon: "mdi:stairs-up" },
    },
    areas: {
      kueche: { area_id: "kueche", name: "Küche", floor_id: "eg", icon: "mdi:stove",
                temperature_entity_id: "sensor.kueche_temp" },
      bad: { area_id: "bad", name: "Bad", floor_id: "og", humidity_entity_id: "sensor.bad_hum" },
      garten: { area_id: "garten", name: "Garten", floor_id: null },
    },
    devices: {
      dev_k: { id: "dev_k", area_id: "kueche" },
      dev_b: { id: "dev_b", area_id: "bad" },
    },
    entities: {
      "light.kueche": { entity_id: "light.kueche", area_id: "kueche" },
      "light.spot_1": { entity_id: "light.spot_1", device_id: "dev_k" },
      "light.spot_2": { entity_id: "light.spot_2", device_id: "dev_k" },
      "light.spot_3": { entity_id: "light.spot_3", device_id: "dev_k" },
      "light.alt_gruppe": { entity_id: "light.alt_gruppe", area_id: "kueche", hidden: true },
      "light.bad": { entity_id: "light.bad", device_id: "dev_b", area_id: "garten" }, // Entität überschreibt Gerät
      "light.lose": { entity_id: "light.lose" },
      "light.led_config": { entity_id: "light.led_config", device_id: "dev_b", entity_category: "config" },
      "cover.bad": { entity_id: "cover.bad", device_id: "dev_b" },
      "binary_sensor.bad_fenster": { entity_id: "binary_sensor.bad_fenster", device_id: "dev_b" },
      "climate.bad": { entity_id: "climate.bad", device_id: "dev_b" },
      "camera.garten": { entity_id: "camera.garten", area_id: "garten" },
      "sensor.kueche_temp": { entity_id: "sensor.kueche_temp", device_id: "dev_k" },
      "lock.haustuer": { entity_id: "lock.haustuer", hidden: true },
      "binary_sensor.rauch_kueche": { entity_id: "binary_sensor.rauch_kueche", device_id: "dev_k" },
      "binary_sensor.sabotage": { entity_id: "binary_sensor.sabotage", device_id: "dev_b", entity_category: "diagnostic" },
      "binary_sensor.bewegung": { entity_id: "binary_sensor.bewegung", device_id: "dev_b" },
      "lock.keller": { entity_id: "lock.keller" },
      "sensor.k_batt": { entity_id: "sensor.k_batt", device_id: "dev_k", entity_category: "diagnostic" },
      "binary_sensor.k_laedt": { entity_id: "binary_sensor.k_laedt", device_id: "dev_k" },
      "sensor.b_batt": { entity_id: "sensor.b_batt", device_id: "dev_b", entity_category: "diagnostic" },
      "binary_sensor.b_problem": { entity_id: "binary_sensor.b_problem", device_id: "dev_b" },
      "sensor.lose_batt": { entity_id: "sensor.lose_batt" },
      "binary_sensor.knopf_batt": { entity_id: "binary_sensor.knopf_batt" },
      "media_player.kueche": { entity_id: "media_player.kueche", device_id: "dev_k" },
      "media_player.tv": { entity_id: "media_player.tv" },
      "media_player.alt": { entity_id: "media_player.alt", area_id: "bad", hidden: true },
      "fan.bad": { entity_id: "fan.bad", device_id: "dev_b" },
      "sensor.bad_temp": { entity_id: "sensor.bad_temp", device_id: "dev_b" },
      "climate.lose": { entity_id: "climate.lose" },
      "weather.home": { entity_id: "weather.home" },
    },
    states: {
      "light.kueche": st("on", { supported_color_modes: ["brightness"] }), "light.spot_1": st("on", { supported_color_modes: ["onoff"] }), "light.spot_2": st("off"),
      "light.spot_3": st("off"), "light.alt_gruppe": st("on"), "light.bad": st("off"),
      "light.lose": st("off"), "light.led_config": st("on"), "cover.bad": st("open", { supported_features: 15 }),
      "binary_sensor.bad_fenster": st("off", { device_class: "window" }),
      "climate.bad": st("heat", { supported_features: 1 }), "camera.garten": st("idle"), "sensor.kueche_temp": st("21"),
      "update.core": st("off"),
      "lock.haustuer": st("locked"), "lock.keller": st("locked"),
      "binary_sensor.rauch_kueche": st("off", { device_class: "smoke" }),
      "binary_sensor.sabotage": st("off", { device_class: "tamper" }),
      "binary_sensor.bewegung": st("off", { device_class: "motion" }),
      "person.martin": st("home"),
      "sensor.k_batt": st("15", { device_class: "battery" }),
      "binary_sensor.k_laedt": st("on", { device_class: "battery_charging" }),
      "sensor.b_batt": st("12", { device_class: "battery" }),
      "binary_sensor.b_problem": st("on", { device_class: "problem" }),
      "sensor.lose_batt": st("unavailable", { device_class: "battery" }),
      "binary_sensor.knopf_batt": st("on", { device_class: "battery" }),
      "media_player.kueche": st("playing"), "media_player.tv": st("off"), "media_player.alt": st("playing"),
      "fan.bad": st("off", { supported_features: 0 }),
      "sensor.bad_temp": st("19.5", { device_class: "temperature" }),
      "sensor.bad_hum": st("55", { device_class: "humidity" }),
      "climate.lose": st("off", { supported_features: 0 }),
      "weather.home": st("sunny", { temperature: 5 }),
    },
  };
}

const cardsOf = (view) => view.sections.flatMap((s) => s.cards);
const headings = (view) => cardsOf(view).filter((c) => c.type === "heading").map((c) => c.heading);

test("Dashboard: Ansichten als View-Strategies, Unterseiten als subview", async () => {
  const hass = mockHass();
  const d = await DashboardExtendedStrategy.generate(
    { type: "custom:dashboard-extended", favorite_entities: ["light.kueche"], hide_welcome_message: true },
    hass
  );
  assert.deepEqual(d.views.map((v) => v.path), ["home", "light", "climate", "security", "maintenance", "media-players", "kueche", "bad", "garten", "other-devices"]);
  assert.equal(d.views[0].strategy.type, `custom:${VIEW_TYPES.home}`);
  assert.deepEqual(d.views[0].strategy.favorite_entities, ["light.kueche"]);
  assert.equal(d.views[0].strategy.hide_welcome_message, true);
  assert.equal(d.views[0].subview, undefined);
  assert.equal(d.views[1].strategy.type, `custom:${VIEW_TYPES.light}`);
  assert.ok(d.views.slice(1).every((v) => v.subview === true));
  assert.equal(d.views[6].strategy.type, `custom:${VIEW_TYPES.area}`);
  assert.equal(d.views[6].strategy.area, "kueche");
  assert.deepEqual(d.views.slice(1, 6).map((v) => v.strategy.type), [VIEW_TYPES.light, VIEW_TYPES.climate,
    VIEW_TYPES.security, VIEW_TYPES.maintenance, VIEW_TYPES.mediaPlayers].map((t) => `custom:${t}`));
  assert.deepEqual(DashboardExtendedStrategy.registryDependencies, ["areas"]);
});

test("Dashboard: Bereich mit vergebenem Pfad (z. B. „climate“) bekommt „area-<id>“", async () => {
  const hass = mockHass();
  hass.areas.climate = { area_id: "climate", name: "Climate", floor_id: "eg" };
  hass.entities["light.climate"] = { entity_id: "light.climate", area_id: "climate" };
  hass.states["light.climate"] = { state: "off", attributes: {} };

  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended" }, hass);
  const paths = d.views.map((v) => v.path);
  assert.equal(new Set(paths).size, paths.length);
  const view = d.views.find((v) => v.title === "Climate" && v.strategy.area);
  assert.equal(view.path, "area-climate");
  assert.equal(view.strategy.area, "climate");
  assert.equal(d.views.find((v) => v.path === "kueche").strategy.area, "kueche");

  // Links auf den Raum zeigen auf den neuen Pfad
  const home = await HomeOverviewViewStrategy.generate({}, hass);
  assert.equal(cardsOf(home).find((c) => c.type === "area" && c.area === "climate").tap_action.navigation_path, "area-climate");
  const light = await LightViewStrategy.generate({}, hass);
  assert.equal(cardsOf(light).find((c) => c.type === "heading" && c.heading === "Climate")
    .tap_action.navigation_path, "area-climate");
});

test("Übersicht: Header, Favoriten, Stockwerke (höchste zuerst), Sidebar", async () => {
  const hass = mockHass();
  const v = await HomeOverviewViewStrategy.generate({ favorite_entities: ["light.kueche", "camera.garten"] }, hass);
  assert.match(v.header.card.content, /morning \{\{ user \}\}\{% elif/); // ohne Komma
  assert.match(v.header.card.content, /now\(\)\.hour/);
  assert.equal(v.max_columns, 3);
  assert.equal(v.sections[0].cards[1].type, "tile");
  assert.equal(v.sections[0].cards[2].type, "picture-entity");
  assert.deepEqual(v.sections[1].visibility, [{ condition: "view_columns", max: 1 }]);
  // Etagen in Registry-Reihenfolge (nicht nach Ebene sortiert), mit Etagen-Symbol
  const floorHeadings = v.sections.filter((s) => s.column_span === 3 && !s.visibility)
    .map((s) => s.cards[0]).filter((c) => ["EG", "OG", "Other areas"].includes(c.heading));
  assert.deepEqual(floorHeadings.map((c) => [c.heading, c.icon]),
    [["EG", "mdi:home-floor-1"], ["OG", "mdi:stairs-up"], ["Other areas", undefined]]);
  assert.deepEqual(v.sidebar.visibility, [{ condition: "view_columns", min: 2 }]);
});

test("Übersicht: eigene Sektionen mit beliebigen Karten nach den Favoriten", async () => {
  const mvg = { type: "custom:content-card-another-mvg", entity: "sensor.fasanerie" };
  const cfg = { type: "custom:dashboard-extended", custom_sections: [{ title: "Abfahrten", cards: [mvg] }] };
  const d = await DashboardExtendedStrategy.generate(cfg, mockHass());
  assert.deepEqual(d.views[0].strategy.custom_sections, cfg.custom_sections);

  const v = await HomeOverviewViewStrategy.generate(
    { favorite_entities: ["light.kueche"], custom_sections: [
      { title: "S-Bahn", icon: "mdi:train", cards: [
        mvg, { ...mvg, entity: "sensor.x", grid_options: { columns: 36 } }, { entity: "ohne.typ" } ] },
      { cards: [{ type: "picture-entity", entity: "camera.tuer" }] },   // ohne Titel: keine Überschrift
      { title: "Leer", cards: [] },                                      // ohne Karten: entfällt
    ] },
    mockHass());
  const idx = v.sections.findIndex((s) => s.cards[0].heading === "S-Bahn");
  const summary = v.sections.findIndex((s) => s.visibility && s.cards[0].heading === "Summaries");   // Zusammenfassungen (mobil)
  assert.ok(summary >= 0);
  assert.equal(idx, summary + 1);                                    // wie im Original: Favoriten, Zusammenfassungen, dann eigene
  const sec = v.sections[idx];
  assert.equal(sec.column_span, 3);
  assert.deepEqual(sec.cards[0], { type: "heading", heading_style: "title", heading: "S-Bahn", icon: "mdi:train" });
  assert.deepEqual(sec.cards.slice(1), [
    { ...mvg, grid_options: { columns: 12 } },
    { ...mvg, entity: "sensor.x", grid_options: { columns: 36 } },
  ]);
  assert.deepEqual(v.sections[idx + 1].cards,
    [{ type: "picture-entity", entity: "camera.tuer", grid_options: { columns: 12 } }]);
  assert.ok(!headings(v).includes("Leer"));

  // ohne Konfiguration oder mit ungültigem Wert keine zusätzlichen Sections
  const none = await HomeOverviewViewStrategy.generate({ custom_sections: "x" }, mockHass());
  const base = await HomeOverviewViewStrategy.generate({}, mockHass());
  assert.equal(none.sections.length, base.sections.length);
  const bad = await HomeOverviewViewStrategy.generate({ custom_sections: [
    { title: "A", cards: "x" }, { title: "B", cards: { type: "tile" } }, null, "y" ] }, mockHass());
  assert.equal(bad.sections.length, base.sections.length);          // ungültiges cards: kein Fehler, Section entfällt
});

test("Übersicht: eigene Sektion einklappbar über Klapp-Karte, Standard zugeklappt", async () => {
  const mvg = { type: "custom:content-card-another-mvg", entity: "sensor.fasanerie" };
  const gen = async (sections) =>
    (await HomeOverviewViewStrategy.generate({ custom_sections: sections }, mockHass())).sections;
  const isCollapsible = (s) => s.cards[0].type === "custom:dashboard-extended-collapsible-card";

  const [sec] = (await gen([{ title: "Abfahrten", icon: "mdi:train", collapsible: true, cards: [mvg] }]))
    .filter(isCollapsible);
  assert.equal(sec.column_span, 3);
  assert.equal(sec.cards.length, 1);
  assert.deepEqual(sec.cards[0], {
    type: "custom:dashboard-extended-collapsible-card", title: "Abfahrten", icon: "mdi:train",
    collapsed: true, storage_key: "section-abfahrten", cards: [{ ...mvg, grid_options: { columns: 12 } }],
    grid_options: { columns: "full" },
  });

  // collapsed: false startet offen; zwei Sektionen bekommen verschiedene Schlüssel
  const two = (await gen([
    { title: "A", collapsible: true, collapsed: false, cards: [mvg] },
    { icon: "mdi:cctv", collapsible: true, cards: [mvg] },
  ])).filter(isCollapsible).map((s) => [s.cards[0].collapsed, s.cards[0].storage_key]);
  assert.deepEqual(two, [[false, "section-a"], [true, "section-mdi-cctv"]]);

  // Umlaute vereinfachen, eigene id hat Vorrang, gleiche Titel bekommen den Index
  const keys = (await gen([
    { title: "Müll", collapsible: true, cards: [mvg] },
    { title: "Öl & Gas", collapsible: true, cards: [mvg] },
    { title: "Abfahrten", id: "bus", collapsible: true, cards: [mvg] },
    { title: "Müll", collapsible: true, cards: [mvg] },
  ])).filter(isCollapsible).map((x) => x.cards[0].storage_key);
  assert.deepEqual(keys, ["section-mull", "section-ol-gas", "section-bus", "section-mull-3"]);

  // ohne collapsible oder ohne Überschrift bleibt es die normale Section
  const plain = await gen([{ title: "A", collapsed: true, cards: [mvg] }, { collapsible: true, cards: [mvg] }]);
  assert.ok(!plain.some(isCollapsible));
});

test("Klapp-Karte: Spalten je Breite, Kartenbreite, gemerkter Zustand", async () => {
  const { gridColumns, cardSpan, readCollapsed, writeCollapsed } = await import("../dist/collapsible-card.js");
  assert.deepEqual([gridColumns(400), gridColumns(700), gridColumns(1200)], [12, 24, 36]);
  assert.equal(cardSpan({ grid_options: { columns: 12 } }, 36), 12);
  assert.equal(cardSpan({ grid_options: { columns: 36 } }, 12), 12);
  assert.equal(cardSpan({ grid_options: { columns: "full" } }, 24), 24);
  assert.equal(cardSpan({}, 36), 12);
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  try {
    assert.equal(readCollapsed("x", true), true);
    writeCollapsed("x", false);
    assert.equal(readCollapsed("x", true), false);
  } finally { delete globalThis.localStorage; }
});

test("Übersicht: ohne Favoriten keine Favoriten-Section, Header abschaltbar", async () => {
  const v = await HomeOverviewViewStrategy.generate({ hide_welcome_message: true }, mockHass());
  assert.equal(v.header, undefined);
  assert.ok(!headings(v).includes("Favorites"));
});

test("Übersicht: Raumkachel = eingebaute Bereichskarte wie computeAreaCard, amber bei Licht an", async () => {
  const v = await HomeOverviewViewStrategy.generate({}, mockHass());
  const of = (area) => cardsOf(v).filter((c) => c.type === "area" && c.area === area);
  // Küche: Lichtgruppe light.kueche → zwei Varianten, genau eine sichtbar
  const [on, off] = of("kueche");
  const base = { type: "area", area: "kueche", display_type: "compact", vertical: true,
    sensor_classes: ["temperature"], grid_options: { rows: 2, columns: 4 },
    tap_action: { action: "navigate", navigation_path: "kueche" } };
  assert.deepEqual(on, { ...base, color: "amber",
    visibility: [{ condition: "state", entity: "light.kueche", state: "on" }] });
  assert.deepEqual(off, { ...base,
    visibility: [{ condition: "state", entity: "light.kueche", state_not: "on" }] });
  // Garten hat keine Gruppe → ODER über die Raumlichter (light.bad gehört per Entität zum Garten)
  const [gOn, gOff] = of("garten");
  assert.deepEqual(gOn.visibility, [{ condition: "state", entity: "light.bad", state: "on" }]);
  assert.equal(gOn.color, "amber");
  // mehrere Raumlichter ohne Gruppe → or-Bedingung bzw. alle aus
  const { areaCards } = await import("../dist/home-overview-view.js");
  const [mOn, mOff] = areaCards(mockHass(), { area_id: "flur" }, ["light.a", "light.b"]);
  assert.deepEqual(mOn.visibility, [{ condition: "or", conditions: [
    { condition: "state", entity: "light.a", state: "on" }, { condition: "state", entity: "light.b", state: "on" }] }]);
  assert.deepEqual(mOff.visibility, [{ condition: "state", entity: "light.a", state_not: "on" },
    { condition: "state", entity: "light.b", state_not: "on" }]);
  assert.deepEqual(gOff.visibility, [{ condition: "state", entity: "light.bad", state_not: "on" }]);
  // Bad: nur Konfig-Licht → eine Karte ohne Bedingung und Farbe
  assert.deepEqual(of("bad").map((c) => [c.color, c.visibility]), [[undefined, undefined]]);
  // keine Mushroom-Karten mehr auf der Übersicht
  assert.ok(!cardsOf(v).some((c) => String(c.type).includes("mushroom")));
});

test("Übersicht: Zusammenfassungen wie im Original (home-summary, Reihenfolge, Links)", async () => {
  const v = await HomeOverviewViewStrategy.generate({}, mockHass());
  const cards = v.sidebar.sections[0].cards;
  assert.equal(cards[0].heading, "Summaries");
  assert.deepEqual(cards.slice(1, 4).map((c) => [c.type, c.hide_empty]),
    [["repairs", true], ["updates", true], ["discovered-devices", true]]);
  // Standardreihenfolge DEFAULT_SUMMARY_KEYS; Energie fehlt (kein Energie-Panel)
  assert.deepEqual(cards.slice(4).map((c) => c.summary ?? c.entity),
    ["light", "climate", "security", "media_players", "maintenance", "weather.home"]);
  assert.deepEqual(cards.slice(4, 9).map((c) => c.tap_action.navigation_path),
    ["light", "climate", "security", "media-players", "maintenance"]);
  assert.deepEqual(cards[9].state_content, ["temperature", "state"]);
  assert.ok(cards.slice(1).every((c) => c.grid_options.columns === 12));
  const mobile = v.sections.find((s) => s.visibility?.[0]?.max === 1);
  assert.ok(mobile.cards.slice(1).every((c) => c.grid_options.columns === 6));
});

test("Übersicht: eigene Reihenfolge, ausgeblendete Zusammenfassungen, Verknüpfungen", async () => {
  const v = await HomeOverviewViewStrategy.generate({ shortcuts: [
    { type: "summary", key: "security" },
    { type: "custom", path: "/dashboard-musik", label: "Musik", icon: "mdi:music", color: "blue" },
    { type: "summary", key: "light", hidden: true },
    { type: "summary", key: "gibtsnicht" },
    { type: "summary", key: "security" },
  ] }, mockHass());
  const cards = v.sidebar.sections[0].cards.slice(4);
  assert.deepEqual(cards.map((c) => c.summary ?? c.type),
    ["security", "shortcut", "climate", "media_players", "maintenance", "tile"]);
  assert.deepEqual(cards[1], { type: "shortcut", label: "Musik", icon: "mdi:music", color: "blue",
    tap_action: { action: "navigate", navigation_path: "/dashboard-musik" }, grid_options: { columns: 12 } });
});

test("Übersicht: aktive Warnungen als alerts-Zusammenfassung, mobil ganz oben", async () => {
  const v = await HomeOverviewViewStrategy.generate({ alert_entities: [
    { entity: "binary_sensor.rauch_kueche" }, { entity: "lock.keller" } ] }, mockHass());
  const alerts = v.sidebar.sections[0].cards[1];
  assert.equal(alerts.summary, "alerts");
  assert.deepEqual(alerts.alert_entities, [{ entity: "binary_sensor.rauch_kueche" }]); // nur Schweregrad „alert“
  assert.equal(alerts.tap_action.navigation_path, "security");
  assert.equal(v.sections[0].cards[0].summary, "alerts");
  const security = v.sidebar.sections[0].cards.find((c) => c.summary === "security");
  assert.equal(security.alert_entities.length, 2);
});

test("Zusammenfassungen: Kalender mit Name und nächstem Termin (Erweiterung)", async () => {
  const hass = { ...mockHass(), locale: { language: "de", time_format: "language" } };
  hass.states = { ...hass.states,
    "calendar.muell": { state: "off", attributes: { friendly_name: "Müllabfuhr", message: "Papiertonne",
      all_day: true, start_time: "2026-12-17 00:00:00", end_time: "2026-12-18 00:00:00" } } };
  const shortcuts = [{ type: "calendar", entity: "calendar.muell" },
    { type: "calendar", entity: "calendar.gibtsnicht" }, { type: "summary", key: "light" }];
  assert.deepEqual(resolveShortcutItems(shortcuts).slice(0, 2), shortcuts.slice(0, 2));
  const v = await HomeOverviewViewStrategy.generate({ shortcuts }, hass);
  const cards = v.sidebar.sections[0].cards.slice(4);
  // Name ohne Gerät/Integration
  const named = { ...hass, entities: { ...hass.entities,
    "calendar.muell": { entity_id: "calendar.muell", name: "Müllabfuhr", device_id: "dev_wcs" } },
    devices: { ...hass.devices, dev_wcs: { id: "dev_wcs", name: "Waste Collection Schedule" } } };
  named.states = { ...hass.states, "calendar.muell": { ...hass.states["calendar.muell"],
    attributes: { ...hass.states["calendar.muell"].attributes, friendly_name: "Waste Collection Schedule Müllabfuhr" } } };
  assert.equal(calendarCard(named, "calendar.muell").primary, "Müllabfuhr");
  assert.equal(entityName({ ...named, formatEntityName: (st, n) => (n.type === "entity" ? "Müll" : "x") },
    "calendar.muell"), "Müll");
  // ohne eigenen Entitätsnamen: Gerätename
  const noName = { ...named, entities: { ...named.entities,
    "calendar.muell": { entity_id: "calendar.muell", device_id: "dev_wcs" } } };
  assert.equal(entityName(noName, "calendar.muell"), "Waste Collection Schedule");
  // unbekannte Kalender werden übersprungen, Kalender steht an seiner Stelle in der Liste
  assert.deepEqual(cards.map((c) => c.entity ?? c.summary).slice(0, 2), ["calendar.muell", "light"]);
  const cal = cards[0];
  assert.equal(cal.type, "custom:mushroom-template-card");
  assert.equal(cal.primary, "Müllabfuhr");
  assert.equal(cal.icon, "mdi:calendar");
  assert.deepEqual(cal.tap_action, { action: "more-info" });
  assert.equal(cal.grid_options.columns, 12);
  const mobile = v.sections.find((s) => s.visibility?.[0]?.max === 1);
  assert.equal(mobile.cards.find((c) => c.entity === "calendar.muell").grid_options.columns, 6);
  // Zeile 2: Titel · Heute/Morgen/Wochentag, Datum; Uhrzeit nur bei Terminen mit Uhrzeit
  assert.match(cal.secondary, /state_attr\('calendar\.muell', 'message'\)/);
  assert.match(cal.secondary, /"Today" if d <= 0 else \("Tomorrow" if d == 1 else /);
  assert.match(cal.secondary, /\["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"\]\[s\.weekday\(\)\]/);
  assert.match(cal.secondary, /"Dezember"\]\[s\.month - 1\]/);
  assert.match(cal.secondary, /\{% if not state_attr\('calendar\.muell', 'all_day'\) %\}/);
  assert.match(cal.secondary, /\{% else %\}Keine anstehenden Termine\{% endif %\}$/);
  // ohne Mushroom: Kachel mit Titel und Beginn
  globalThis.customElements = { get: () => undefined };
  try {
    assert.deepEqual(calendarCard(hass, "calendar.muell"), { type: "tile", entity: "calendar.muell",
      name: "Müllabfuhr", icon: "mdi:calendar",
      state_content: ["message", "start_time"], tap_action: { action: "more-info" } });
  } finally { delete globalThis.customElements; }
});

test("Kalender: Farbe aus den Kalender-Einstellungen, Ziel konfigurierbar", async () => {
  const hass = { ...mockHass(), locale: { language: "de" } };
  hass.states = { ...hass.states,
    "calendar.muell": { state: "off", attributes: { friendly_name: "Müllabfuhr" } },
    "calendar.feiertage": { state: "on", attributes: { friendly_name: "Feiertage" } } };
  const asked = [];
  hass.callWS = async (msg) => {
    if (msg.type !== "config/entity_registry/get_entries") return undefined;
    asked.push(...msg.entity_ids);
    return { "calendar.muell": { options: { calendar: { color: "blue" } } },
             "calendar.feiertage": { options: {} } };
  };
  const v = await HomeOverviewViewStrategy.generate({ shortcuts: [
    { type: "calendar", entity: "calendar.muell", path: "/dashboard-mullabfuhr" },
    { type: "calendar", entity: "calendar.feiertage" } ] }, hass);
  assert.deepEqual(asked, ["calendar.muell", "calendar.feiertage"]);
  const [muell, feiertage] = v.sidebar.sections[0].cards.slice(4, 6);
  // eigene Farbe → Themenfarbe; ohne: Zustandsfarbe wie die Kachel des Originals
  assert.equal(muell.color, "var(--blue-color)");
  assert.equal(feiertage.color,
    "{{ 'var(--state-calendar-active-color)' if is_state('calendar.feiertage', 'on') else '' }}");
  // Ziel: path → navigieren, sonst Termine (more-info)
  assert.deepEqual(muell.tap_action, { action: "navigate", navigation_path: "/dashboard-mullabfuhr" });
  assert.deepEqual(feiertage.tap_action, { action: "more-info" });
  assert.equal(calendarCard(hass, "calendar.muell", { color: "#123456" }).color, "#123456");
});

test("dateTimeTemplate: Jinja-Ausdruck wie Intl.DateTimeFormat in der Sprache des Benutzers", () => {
  // Wochentag, Tag und Monat ausgeschrieben wie formatDateWeekdayDay
  assert.equal(dateTimeTemplate("de", { weekday: "long", month: "long", day: "numeric" }, "s"),
    '["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"][s.weekday()] ~ ", " ~ '
    + '(s.day | string) ~ ". " ~ ["Januar","Februar","März","April","Mai","Juni","Juli","August",'
    + '"September","Oktober","November","Dezember"][s.month - 1]');
  // Uhrzeit wie formatTime: 24 h (de, „9:05“), 12 h mit AM/PM (en)
  assert.equal(dateTimeTemplate("de", { hour: "numeric", minute: "2-digit", hourCycle: "h23" }, "s"),
    '(s.hour | string) ~ ":" ~ ("%02d" | format(s.minute))');
  // (ICU trennt AM/PM je nach Version mit schmalem geschütztem Leerzeichen)
  assert.equal(dateTimeTemplate("en", { hour: "numeric", minute: "2-digit", hourCycle: "h12" }, "s")
    .replace(/\u202f/g, " "),
    '(((s.hour + 11) % 12 + 1) | string) ~ ":" ~ ("%02d" | format(s.minute)) ~ " " ~ ("AM" if s.hour < 12 else "PM")');
  assert.equal(useAmPm({ language: "en", time_format: "language" }), true);
  assert.equal(useAmPm({ language: "de", time_format: "language" }), false);
  assert.equal(useAmPm({ language: "de", time_format: "12" }), true);
});

test("resolveShortcutItems wie data/home_shortcuts.ts", () => {
  assert.deepEqual(resolveShortcutItems(undefined).map((i) => i.key),
    ["light", "climate", "security", "media_players", "maintenance", "weather", "energy"]);
});

test("Licht-Seite: Filter, Etagen, Platzhalter, Lichter ohne Bereich", async () => {
  const hass = mockHass();
  assert.deepEqual(visibleLights(hass).sort(),
    ["light.bad", "light.kueche", "light.lose", "light.spot_1", "light.spot_2", "light.spot_3"]);
  const v = await LightViewStrategy.generate({}, hass);
  assert.equal(v.max_columns, 2);
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading), ["EG", "Other areas", "Other lights"]);
  const eg = v.sections[0].cards;
  assert.equal(eg[0].icon, "mdi:home-floor-1");
  assert.equal(eg[1].heading, "Küche");
  assert.equal(eg[1].tap_action.navigation_path, "kueche");
  assert.equal(eg[2].type, "toggle-group");
  // 4 Lichter: Platzhalter vor der 4. Kachel
  assert.deepEqual(eg.slice(3).map((c) => c.type), ["tile", "tile", "tile", "vertical-stack", "tile"]);
  assert.deepEqual(v.sections[2].cards.slice(1), [{ type: "tile", entity: "light.lose" }]);
});

test("Raum-Seite wie home-area-view-strategy: Zusammenfassungen, Geräte, Batterie-Badge", async () => {
  const hass = mockHass();
  hass.devices.dev_b.name = "Bad-Sensor";
  hass.entities["sensor.bad_temp"].device_id = "dev_b";
  const v = await HomeAreaViewStrategy.generate({ area: "bad" }, hass);
  assert.deepEqual(v.header, { badges_position: "bottom" });
  assert.deepEqual(v.badges, [{ entity: "sensor.bad_hum", type: "entity", color: "indigo" }]);
  // Raumklima (climate, fan, cover, Fenster) und Sicherheit (Fenster) – Reihenfolge nach Filter
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading), ["Climate", "Security", "", "Bad-Sensor"]);
  assert.deepEqual(v.sections[0].cards.slice(1).map((c) => c.entity),
    ["climate.bad", "fan.bad", "cover.bad", "binary_sensor.bad_fenster"]);
  assert.equal(v.sections[0].cards[0].tap_action.navigation_path, "climate");
  // Übrige Entitäten nach Gerät: Sensor + Bewegungsmelder, Batterie als Badge, Name = Entität
  const device = v.sections[3];
  // Reihenfolge der Zustände; Problem-Sensor (Wartung) bleibt wie im Original beim Gerät
  assert.deepEqual(device.cards.slice(1).map((c) => c.entity),
    ["binary_sensor.bewegung", "binary_sensor.b_problem", "sensor.bad_temp"]);
  assert.deepEqual(device.cards[1].name, { type: "entity" });
  assert.deepEqual(device.cards[0].badges, [{ entity: "sensor.b_batt", type: "entity",
    tap_action: { action: "more-info" } }]);
  // Konfig-Licht erscheint nicht; Sabotage (Diagnose) gehört laut securityEntityFilters zur Sicherheit
  const all = v.sections.flatMap((s) => s.cards.map((c) => c.entity));
  assert.ok(!all.includes("light.led_config"));
  assert.ok(v.sections[1].cards.some((c) => c.entity === "binary_sensor.sabotage"));
  assert.equal(v.sections[2].column_span, 3); // Trenner vor den Geräten
  assert.equal(v.max_columns, 3);
});

test("Raum-Seite: Licht-Badges an/aus, Mediaplayer, einzelne Section doppelt breit", async () => {
  const hass = mockHass();
  const v = await HomeAreaViewStrategy.generate({ area: "kueche" }, hass);
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading),
    ["Lights", "Security", "Media players", "", "Unnamed device"]);
  const [on, off] = v.sections[0].cards[0].badges;
  assert.equal(on.tap_action.perform_action, "light.turn_on");
  assert.equal(off.tap_action.perform_action, "light.turn_off");
  assert.equal(v.sections[0].cards[0].tap_action.navigation_path, "light");
  assert.ok(!v.sections[0].cards.some((c) => c.entity === "light.alt_gruppe"));
  const leer = { ...hass, entities: { "light.lose": { entity_id: "light.lose", area_id: "garten" } } };
  const nurLicht = await HomeAreaViewStrategy.generate({ area: "garten" }, leer);
  assert.equal(nurLicht.sections.length, 1);
  assert.equal(nurLicht.sections[0].column_span, 2);
});

test("Raum-Seite: unbekannter Bereich wirft Fehler", async () => {
  await assert.rejects(HomeAreaViewStrategy.generate({ area: "nope" }, mockHass()), /„nope“|“nope”/);
});

test("Sicherheit: Filter wie securityEntityFilters", () => {
  assert.deepEqual(findSecurityEntities(mockHass()).sort(), [
    "binary_sensor.bad_fenster", "binary_sensor.rauch_kueche", "binary_sensor.sabotage",
    "camera.garten", "lock.keller",
  ]);
});

test("Sicherheit: Etagen, Raumlinks, Tiles ohne Features, Geräte ohne Bereich, Logbuch", async () => {
  const hass = mockHass();
  const v = await SecurityViewStrategy.generate({}, hass);
  assert.equal(v.max_columns, 3);
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading), ["EG", "OG", "Other areas", "Other devices"]);
  const eg = v.sections[0].cards;
  assert.equal(eg[1].heading, "Küche");
  assert.equal(eg[1].tap_action.navigation_path, "kueche");
  assert.deepEqual(eg[2], { type: "tile", entity: "binary_sensor.rauch_kueche" });
  assert.equal(v.sections[2].cards[2].type, "picture-entity");
  assert.deepEqual(v.sections[3].cards.slice(1), [{ type: "tile", entity: "lock.keller" }]);
  const log = v.sidebar.sections[0].cards[1];
  assert.equal(log.type, "logbook");
  assert.ok(log.target.entity_id.includes("person.martin"));
  assert.equal(v.sidebar.visibility, undefined);
});

test("Sicherheit: Favoriten nur aus Sicherheits-Entitäten, Warnungen mit Schweregrad", async () => {
  const hass = mockHass();
  const v = await SecurityViewStrategy.generate({
    favorite_entities: ["lock.keller", "light.kueche"],
    alert_entities: [{ entity: "binary_sensor.rauch_kueche" }, { entity: "lock.keller" },
                     { entity: "sensor.kueche_temp" }],
  }, hass);
  assert.deepEqual(v.sections[0].cards.slice(1).map((c) => c.entity), ["lock.keller"]);
  const alerts = v.sidebar.sections[0];
  assert.deepEqual(alerts.cards.slice(1).map((c) => [c.entity, c.alert_color]),
    [["binary_sensor.rauch_kueche", "red"], ["lock.keller", "amber"]]);
  assert.deepEqual(alerts.cards[2].visibility[0].state, ["jammed", "unlocked", "open"]);
  assert.equal(alertSeverity({ entity: "lock.keller", severity: "alert" }, hass.states["lock.keller"]), "alert");
});

test("Sicherheit: ohne Logbuch nur Warnungen, Sidebar dann nur bei aktiver Warnung", async () => {
  const hass = { ...mockHass(), config: { components: [] } };
  const v = await SecurityViewStrategy.generate({ alert_entities: [{ entity: "lock.keller" }] }, hass);
  assert.equal(v.sidebar.sections.length, 1);
  assert.equal(v.sidebar.visibility[0].condition, "or");
  const none = await SecurityViewStrategy.generate({}, hass);
  assert.equal(none.sidebar, undefined);
});

test("Wartung: Filter und Zähler wie maintenance-view-strategy", () => {
  const hass = mockHass();
  const ids = findMaintenanceEntities(hass);
  // Reihenfolge: erst Sensor-Batterien, dann binäre Batterie/Problem; Diagnose-Batterien zählen mit
  assert.deepEqual(ids, ["sensor.k_batt", "sensor.b_batt", "sensor.lose_batt",
                         "binary_sensor.b_problem", "binary_sensor.knopf_batt"]);
  // k_batt lädt gerade → nicht „niedrig“; unavailable ist keine Zahl
  assert.deepEqual(filterLowBatteryEntities(hass, ids), ["sensor.b_batt", "binary_sensor.knopf_batt"]);
  assert.deepEqual(filterProblemEntities(hass, ids), ["binary_sensor.b_problem"]);
  assert.deepEqual(filterUnavailableBatteryEntities(hass, ids), ["sensor.lose_batt"]);
});

test("Wartung: Etagen/Räume, Gerätename, Problem mit Entitätsname, Geräte ohne Bereich", async () => {
  const v = await MaintenanceViewStrategy.generate({}, mockHass());
  assert.equal(v.max_columns, 2);
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading), ["EG", "OG", "Other devices"]);
  assert.deepEqual(v.sections[0].cards[1], { type: "heading", heading_style: "subtitle", heading: "Küche",
    tap_action: { action: "navigate", navigation_path: "kueche" } });
  assert.deepEqual(v.sections[0].cards[2].name, { type: "device" });
  const og = v.sections[1].cards;
  assert.deepEqual(og.find((c) => c.entity === "binary_sensor.b_problem").name,
                   [{ type: "device" }, { type: "entity" }]);
  assert.deepEqual(v.sections[2].cards.slice(1).map((c) => [c.entity, c.name]),
    [["sensor.lose_batt", { type: "entity" }], ["binary_sensor.knopf_batt", { type: "entity" }]]);
});

test("Kachel-Funktionen nur, wenn die Entität sie unterstützt", async () => {
  const k = await HomeAreaViewStrategy.generate({ area: "kueche" }, mockHass());
  const byId = Object.fromEntries(k.sections.flatMap((s) => s.cards).filter((c) => c.entity).map((c) => [c.entity, c]));
  assert.deepEqual(byId["light.kueche"].features, [{ type: "light-brightness" }]);
  assert.equal(byId["light.spot_1"].features, undefined); // nur an/aus
});

test("Klima: Bereichssensoren mit Verlauf, Filter, Geräte ohne Bereich", async () => {
  const hass = mockHass();
  assert.equal(hasClimateEntities(hass), true);
  const v = await ClimateViewStrategy.generate({}, hass);
  assert.equal(v.max_columns, 2);
  assert.deepEqual(v.sections.map((s) => s.cards[0].heading), ["EG", "OG", "Other devices"]);
  const eg = v.sections[0].cards;
  assert.deepEqual(eg[1].tap_action.navigation_path, "kueche");
  assert.deepEqual(eg[2], { type: "tile", entity: "sensor.kueche_temp", name: "Temperature",
                            features: [{ type: "trend-graph" }] });
  const og = v.sections[1].cards.map((c) => c.entity ?? c.heading);
  assert.deepEqual(og, ["OG", "Bad", "sensor.bad_hum", "climate.bad", "fan.bad", "cover.bad",
                        "binary_sensor.bad_fenster"]);
  assert.deepEqual(v.sections[1].cards[3].features, [{ type: "target-temperature" }]);
  assert.equal(v.sections[1].cards[4].features, undefined); // Lüfter ohne SET_SPEED
  assert.deepEqual(v.sections[2].cards.slice(1), [{ type: "tile", entity: "climate.lose" }]);
});

test("Medien: media-control je Raum, versteckte raus, Player ohne Bereich", async () => {
  const v = await MediaPlayersViewStrategy.generate({}, mockHass());
  assert.equal(v.max_columns, 2);
  assert.deepEqual(v.sections.map((s) => s.cards.map((c) => c.entity ?? c.heading)),
    [["EG", "Küche", "media_player.kueche"], ["Other media players", "media_player.tv"]]);
  assert.equal(v.sections[0].cards[2].type, "media-control");
});

test("Temperaturformat aus Sprache/Region und Anzeigegenauigkeit", () => {
  const hass = mockHass();
  hass.entities["sensor.kueche_temp"].display_precision = 1;
  hass.states["sensor.kueche_temp"].attributes.unit_of_measurement = "°C";
  hass.locale = { language: "de", number_format: "language" };
  assert.equal(decimalSeparator(hass), ",");
  const tpl = formattedStateTemplate(hass, "sensor.kueche_temp");
  assert.match(tpl, /'%\.1f'/);
  assert.match(tpl, /replace\('\.', ','\)/);
  assert.match(tpl, /\u00a0°C\{% endif %\}$/);
  for (const [nf, sep] of [["comma_decimal", "."], ["decimal_comma", ","], ["none", "."]]) {
    hass.locale = { language: "de", number_format: nf };
    assert.equal(decimalSeparator(hass), sep, nf);
  }
  hass.locale = { language: "en", number_format: "language" };
  assert.equal(decimalSeparator(hass), ".");
  delete hass.entities["sensor.kueche_temp"].display_precision;
  assert.match(formattedStateTemplate(hass, "sensor.kueche_temp"), /\{\{ v \| replace/);
});

test("Wetter-Entität: Auswahl aus der Konfiguration, sonst automatisch wie im Original", async () => {
  const hass = mockHass();
  hass.states["weather.berg"] = { state: "snowy", attributes: {} };
  hass.entities["weather.berg"] = { entity_id: "weather.berg" };
  hass.states["weather.aaa"] = { state: "sunny", attributes: {} };
  hass.entities["weather.aaa"] = { entity_id: "weather.aaa", hidden: true };
  assert.equal(resolveWeatherEntity(hass), "weather.berg");           // aaa versteckt
  assert.equal(resolveWeatherEntity(hass, "weather.home"), "weather.home");
  assert.equal(resolveWeatherEntity(hass, "weather.gibtsnicht"), "weather.berg");
  const v = await HomeOverviewViewStrategy.generate({ weather_entity: "weather.home" }, hass);
  assert.equal(v.sidebar.sections[0].cards.find((c) => c.type === "tile").entity, "weather.home");
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended",
    weather_entity: "weather.home" }, hass);
  assert.equal(d.views[0].strategy.weather_entity, "weather.home");
});

test("Wetterkarte: Kachel wie im Original, sonst gewählte Karte mit Grundeinstellungen", async () => {
  const { weatherCard } = await import("../dist/home-overview-view.js");
  const hass = mockHass();
  const tile = weatherCard(hass, "weather.home");
  assert.equal(tile.type, "tile");
  assert.deepEqual(tile.state_content, ["temperature", "state"]);
  // Grundeinstellungen für die Kachel gelten auch ohne weather_card
  assert.equal(weatherCard(hass, "weather.home",
    { weather_card_options: { type: "tile", vertical: true } }).vertical, true);
  // eingebaute Wettervorhersage: eigene Karte, Optionen nur für genau diesen Typ
  const fc = weatherCard(hass, "weather.home", { weather_card: "weather-forecast",
    weather_card_options: { type: "weather-forecast", forecast_type: "hourly" } });
  assert.deepEqual(fc, { type: "weather-forecast", entity: "weather.home", forecast_type: "hourly" });
  assert.equal(weatherCard(hass, "weather.home", { weather_card: "weather-forecast",
    weather_card_options: { type: "tile", vertical: true } }).vertical, undefined);

  // Übersicht: Kachel mobil halbe Breite, andere Wetterkarte mobil volle Breite
  const mobile = (v) => v.sections.find((s) => s.cards?.some((c) => c.entity === "weather.home"));
  let v = await HomeOverviewViewStrategy.generate({ weather_entity: "weather.home" }, hass);
  assert.deepEqual(mobile(v).cards.find((c) => c.entity === "weather.home").grid_options, { columns: 6 });
  v = await HomeOverviewViewStrategy.generate({ weather_entity: "weather.home", weather_card: "weather-forecast" }, hass);
  assert.deepEqual(mobile(v).cards.find((c) => c.entity === "weather.home").grid_options, { columns: 12 });
  assert.equal(v.sidebar.sections[0].cards.find((c) => c.entity === "weather.home").type, "weather-forecast");

  // Dashboard reicht beide Optionen an die Übersicht durch
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended",
    weather_card: "weather-forecast", weather_card_options: { type: "weather-forecast", show_forecast: false } }, hass);
  assert.equal(d.views[0].strategy.weather_card, "weather-forecast");
  assert.deepEqual(d.views[0].strategy.weather_card_options, { type: "weather-forecast", show_forecast: false });
});

test("Kartentypen: Auswahl je Entitätstyp, sonst Karte des Originals", async () => {
  const tile = { type: "tile", entity: "light.kueche", features: [{ type: "light-brightness" }] };
  assert.equal(withCardType(undefined, "light.kueche", tile), tile);
  assert.equal(withCardType({ cover: "custom:x" }, "light.kueche", tile), tile);
  assert.deepEqual(withCardType({ light: "custom:mushroom-light-card" }, "light.kueche", tile),
    { type: "custom:mushroom-light-card", entity: "light.kueche" });
  // Raumseite und Licht-Seite übernehmen die Auswahl, Überschriften bleiben unverändert
  const hass = mockHass();
  const ct = { light: "light", climate: "thermostat" };
  const room = await HomeAreaViewStrategy.generate({ area: "kueche", card_types: ct }, hass);
  const lightCards = room.sections[0].cards;
  assert.equal(lightCards[0].type, "heading");
  assert.ok(lightCards.slice(1).every((c) => c.type === "light"));
  const bad = await HomeAreaViewStrategy.generate({ area: "bad", card_types: ct }, hass);
  assert.deepEqual(bad.sections[0].cards[1], { type: "thermostat", entity: "climate.bad" });
  assert.equal(bad.sections[0].cards[2].type, "tile"); // Lüfter: kein Eintrag → Original
  const lv = await LightViewStrategy.generate({ card_types: ct }, hass);
  assert.ok(lv.sections.flatMap((s) => s.cards).filter((c) => c.entity).every((c) => c.type === "light"));
  assert.ok(lv.sections[0].cards.some((c) => c.type === "toggle-group")); // bleibt
  // Dashboard reicht card_types an alle Ansichten weiter
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended", card_types: ct }, hass);
  assert.ok(d.views.every((v) => v.strategy.card_types === ct));
  assert.equal(applyCardTypes({ sections: [] }, ct).sections.length, 0);
  assert.equal(BUILTIN_CARDS.thermostat[0], "climate");
});

test("Bubble Card: Varianten als Vorlage mit card_type/button_type", () => {
  const tile = { type: "tile", entity: "cover.bad" };
  assert.deepEqual(withCardType({ cover: "custom:bubble-card#cover" }, "cover.bad", tile),
    { type: "custom:bubble-card", card_type: "cover", entity: "cover.bad" });
  assert.deepEqual(withCardType({ light: "custom:bubble-card#button-slider" }, "light.kueche",
    { type: "tile", entity: "light.kueche" }),
    { type: "custom:bubble-card", card_type: "button", button_type: "slider", show_state: true,
      entity: "light.kueche" });
  const slider = BUBBLE_PRESETS.find(([id]) => id.endsWith("button-slider"))[2];
  assert.ok(slider.includes("media_player") && !slider.includes("sensor"));
});

test("Wartung: Battery-Notes-Sensor zeigt Tage seit Batteriewechsel", async () => {
  const hass = mockHass();
  hass.locale = { language: "de", number_format: "language" };
  hass.devices.dev_k.name = "Thermometer Küche";
  hass.entities["sensor.k_plus"] = { entity_id: "sensor.k_plus", device_id: "dev_k",
    platform: "battery_notes", entity_category: "diagnostic", display_precision: 1 };
  hass.states["sensor.k_plus"] = { state: "87.0", attributes: { device_class: "battery",
    unit_of_measurement: "%", battery_last_replaced: "2026-07-30T20:34:44+00:00" } };
  assert.ok(isBatteryNotesSensor(hass, "sensor.k_plus"));
  assert.ok(!isBatteryNotesSensor(hass, "sensor.k_batt"));
  const card = batteryNotesCard(hass, "sensor.k_plus");
  assert.equal(card.type, "custom:mushroom-template-card");
  assert.equal(card.primary, "Thermometer Küche");
  assert.match(card.secondary, /\u00a0%\{% endif %\}/);            // „87,0 %“
  assert.match(card.secondary, /battery_last_replaced/);
  assert.match(card.secondary, /"1 Tag" if d == 1 else "" ~ d ~ " Tage"/);
  const v = await MaintenanceViewStrategy.generate({}, hass);
  const all = v.sections.flatMap((s) => s.cards);
  assert.equal(all.find((c) => c.entity === "sensor.k_plus").type, "custom:mushroom-template-card");
  assert.equal(all.find((c) => c.entity === "sensor.k_batt").type, "tile");   // normale Batterie
  const gewaehlt = await MaintenanceViewStrategy.generate({ card_types: { sensor: "gauge" } }, hass);
  assert.equal(gewaehlt.sections.flatMap((s) => s.cards).find((c) => c.entity === "sensor.k_plus").type,
    "gauge");                                                        // Kartentyp-Auswahl hat Vorrang
  const aus = await MaintenanceViewStrategy.generate({ battery_notes_days: false }, hass);
  assert.equal(aus.sections.flatMap((s) => s.cards).find((c) => c.entity === "sensor.k_plus").type,
    "tile");                                                         // abgeschaltet → Kachel
});

test("Mehrfach-Player-Karten: eine Karte pro Raum, Sonos nur für Sonos-Player", async () => {
  const { applyCardTypes } = await import("../dist/strategy-helpers.js");
  const hass = { entities: { "media_player.a": { platform: "sonos" }, "media_player.b": { platform: "sonos" },
    "media_player.tv": { platform: "webostv" } } };
  const view = { sections: [{ cards: [
    { type: "heading", heading: "Wohnzimmer" },
    { type: "media-control", entity: "media_player.a" },
    { type: "media-control", entity: "media_player.b" },
    { type: "media-control", entity: "media_player.tv" },
    { type: "heading", heading: "Küche" },
    { type: "media-control", entity: "media_player.c" },
  ] }] };
  const maxi = applyCardTypes(view, { media_player: "custom:maxi-media-player" }, hass).sections[0].cards;
  assert.deepEqual(maxi.map((c) => c.type), ["heading", "custom:maxi-media-player", "heading",
    "custom:maxi-media-player"]);
  assert.deepEqual(maxi[1].entities, ["media_player.a", "media_player.b", "media_player.tv"]);
  assert.equal(maxi[1].entityId, "media_player.a");
  const sonos = applyCardTypes(view, { media_player: "custom:sonos-card" }, hass).sections[0].cards;
  assert.deepEqual(sonos[1], { type: "custom:sonos-card", entityId: "media_player.a",
    entities: ["media_player.a", "media_player.b"] });
  assert.equal(sonos[2].type, "media-control");                     // kein Sonos-Player
});

test("Karte mit getEntitySuggestion: Vorschlag der Karte je Entität", async () => {
  const { withCardType } = await import("../dist/strategy-helpers.js");
  const hadWindow = "window" in globalThis;
  globalThis.window = { customCards: [{ type: "demo-card",
    getEntitySuggestion: (_h, id) => id.startsWith("light.")
      ? [{ config: { type: "custom:demo-card", entity: id, mode: "x" } }] : null }] };
  try {
    const hass = { states: {}, entities: {} };
    assert.deepEqual(withCardType({ light: "custom:demo-card" }, "light.a", { type: "tile", entity: "light.a" }, hass),
      { type: "custom:demo-card", entity: "light.a", mode: "x" });
    assert.equal(withCardType({ switch: "custom:demo-card" }, "switch.b", { type: "tile", entity: "switch.b" }, hass).type,
      "tile");                                                        // kein Vorschlag → Original
  } finally { if (!hadWindow) delete globalThis.window; }
});

test("Medien: Maxi/Sonos fasst alle passenden Player in einer Karte zusammen", async () => {
  const { MediaPlayersViewStrategy } = await import("../dist/media-players-view.js");
  const hass = mockHass();
  const add = (id, area, platform) => {
    hass.entities[id] = { entity_id: id, area_id: area, platform };
    hass.states[id] = { state: "idle", attributes: {} };
  };
  add("media_player.k_sonos", "kueche", "sonos");
  add("media_player.b_sonos", "bad", "sonos");
  add("media_player.k_tv", "kueche", "webostv");
  const all = (v) => v.sections.flatMap((s) => s.cards);
  const maxi = await MediaPlayersViewStrategy.generate({ card_types: { media_player: "custom:maxi-media-player" } }, hass);
  const maxiCards = all(maxi).filter((c) => c.type === "custom:maxi-media-player");
  assert.equal(maxiCards.length, 1);
  const { findMediaPlayers } = await import("../dist/media-players-view.js");
  assert.deepEqual([...maxiCards[0].entities].sort(), [...findMediaPlayers(hass)].sort());
  assert.ok(!all(maxi).some((c) => c.type === "media-control"));
  const sonos = await MediaPlayersViewStrategy.generate({ card_types: { media_player: "custom:sonos-card" } }, hass);
  const sonosCards = all(sonos).filter((c) => c.type === "custom:sonos-card");
  assert.equal(sonosCards.length, 1);
  assert.deepEqual([...sonosCards[0].entities].sort(), ["media_player.b_sonos", "media_player.k_sonos"]);
  assert.ok(all(sonos).some((c) => c.type === "media-control" && c.entity === "media_player.k_tv"));
});

test("i18n: alle Sprachen vollständig, Begrüßung in der Sprache des Benutzers", async () => {
  const { STRING_KEYS, t, language } = await import("../dist/i18n.js");
  for (const lang of Object.keys(STRING_KEYS)) assert.deepEqual(STRING_KEYS[lang], STRING_KEYS.de, lang);
  assert.equal(language({ locale: { language: "fr" } }), "fr");
  assert.equal(language({ locale: { language: "es-419" } }), "es");
  assert.equal(language({ locale: { language: "nl" } }), "en");
  assert.equal(t({ locale: { language: "it" } }, "greeting_evening", { user: "Martin" }), "Buonasera Martin");
  const { HomeOverviewViewStrategy } = await import("../dist/home-overview-view.js");
  const hass = mockHass();
  hass.locale = { language: "fr", number_format: "language" };
  const v = await HomeOverviewViewStrategy.generate({}, hass);
  assert.match(v.header.card.content, /Bonjour \{\{ user \}\}.*Bonsoir \{\{ user \}\}/);
});

test("Strategien werden neu erzeugt, sobald Übersetzungen geladen sind", async () => {
  const { StrategyBase } = await import("../dist/strategy-helpers.js");
  const { HomeOverviewViewStrategy } = await import("../dist/home-overview-view.js");
  const h = mockHass();
  for (const S of [DashboardExtendedStrategy, HomeOverviewViewStrategy]) {
    assert.equal(S.shouldRegenerate({}, h, { ...h }), false, S.name);
    assert.equal(S.shouldRegenerate({}, h, { ...h, localize: (k) => k }), true, S.name);
    assert.equal(S.shouldRegenerate({}, h, { ...h, locale: { language: "fr" } }), true, S.name);
    assert.equal(S.shouldRegenerate({}, h, { ...h, areas: {} }), true, S.name);
  }
  // Basisklasse ohne registryDependencies: Standard wie im HA-Frontend
  assert.equal(StrategyBase.shouldRegenerate({}, h, { ...h, floors: {} }), true);
  assert.equal(StrategyBase.shouldRegenerate({}, h, { ...h, panels: {} }), false);
});

test("Eigene Sektionen: enabled: false blendet aus, Schlüssel der übrigen bleiben stabil", async () => {
  const { customSections } = await import("../dist/home-overview-view.js");
  const card = { type: "tile", entity: "sun.sun" };
  const all = [
    { title: "Müll", collapsible: true, cards: [card] },
    { title: "Müll", collapsible: true, cards: [card] },
    { title: "Kamera", cards: [card] },
  ];
  const keys = (s) => s.map((x) => x.cards[0].storage_key ?? x.cards[0].heading);
  assert.deepEqual(keys(customSections(all)), ["section-mull", "section-mull-1", "Kamera"]);
  const off = all.map((s, i) => (i === 0 ? { ...s, enabled: false } : s));
  assert.deepEqual(keys(customSections(off)), ["section-mull-1", "Kamera"]);
  assert.deepEqual(keys(customSections(all.map((s) => ({ ...s, enabled: false })))), []);
  assert.equal(customSections([{ ...all[2], enabled: true }]).length, 1);
  const v = await HomeOverviewViewStrategy.generate({ custom_sections: off.slice(0, 1) }, mockHass());
  const base = await HomeOverviewViewStrategy.generate({}, mockHass());
  assert.equal(v.sections.length, base.sections.length);
});

test("Raumseite: Fehlermeldungen in der Sprache des Benutzers", async () => {
  const h = { ...mockHass(), locale: { language: "de" } };
  await assert.rejects(HomeAreaViewStrategy.generate({}, h), /Kein Bereich angegeben/);
  await assert.rejects(HomeAreaViewStrategy.generate({ area: "gibtsnicht" }, h), /Unbekannter Bereich „gibtsnicht“/);
  await assert.rejects(HomeAreaViewStrategy.generate({ area: "gibtsnicht" }, { ...h, locale: { language: "en" } }),
    /Unknown area “gibtsnicht”/);
});

test("i18n: jeder verwendete HA-Schlüssel hat einen englischen Ersatztext, keine Anzeigetexte im Quelltext", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { HA_FALLBACKS, localize } = await import("../dist/i18n.js");
  const dir = new URL("../dist/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "i18n.js");
  const used = new Set();
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), "utf8");
    for (const m of src.matchAll(/(?:\blocalize\(\s*(?:hass|this\._hass|h)\s*,|this\._t\()\s*"([^"]+)"\s*([,)])/g)) {
      used.add(m[1]);
      // kein zweiter String-Parameter (= statischer Ersatztext) mehr
      const rest = src.slice(m.index + m[0].length).trimStart();
      if (m[2] === ",") assert.ok(!/^["`]/.test(rest), `${f}: Ersatztext für ${m[1]}`);
    }
    // keine Umlaute außerhalb von Kommentaren = keine deutschen Anzeigetexte
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
    for (const m of code.matchAll(/["`][^"`\n]*[äöüÄÖÜß][^"`\n]*["`]/g)) assert.fail(`${f}: ${m[0]}`);
  }
  for (const key of used) assert.ok(key in HA_FALLBACKS, `kein Ersatztext für ${key}`);
  assert.equal(localize({ localize: (k) => k }, "ui.panel.lovelace.strategy.light.turn_on_area", { area: "Bad" }),
    "Off, turn on all lights in Bad");
  assert.equal(localize({ localize: () => "Aus, alles an" }, "ui.panel.lovelace.strategy.light.turn_on_area"), "Aus, alles an");
  assert.equal(localize({}, "gibt.es.nicht"), undefined);
});

test("Übersicht: Einstellungen der Bereichskacheln (Lichtstatus, Temperatur, Kartentyp)", async () => {
  const of = (v, area) => cardsOf(v).filter((c) => c.area === area);
  const std = await HomeOverviewViewStrategy.generate({}, mockHass());
  assert.equal(of(std, "kueche").length, 2);
  // Lichtstatus aus → eine Karte ohne Farbe und Bedingung
  const noLight = await HomeOverviewViewStrategy.generate({ area_light_status: false }, mockHass());
  assert.deepEqual(of(noLight, "kueche").map((c) => [c.type, c.color, c.visibility]), [["area", undefined, undefined]]);
  // Temperatur aus → keine sensor_classes
  const noTemp = await HomeOverviewViewStrategy.generate({ area_temperature: false }, mockHass());
  assert.ok(of(noTemp, "kueche").every((c) => c.sensor_classes.length === 0));
  // installierte Bereichskarte (unter Node ohne customElements: wird verwendet)
  const plus = await HomeOverviewViewStrategy.generate({ area_card: "custom:area-card-plus" }, mockHass());
  assert.deepEqual(of(plus, "kueche"), [{ type: "custom:area-card-plus", area: "kueche",
    tap_action: { action: "navigate", navigation_path: "kueche" } }]);
  // Dashboard reicht die Optionen an die Übersicht weiter
  const d = await DashboardExtendedStrategy.generate(
    { type: "custom:dashboard-extended", area_card: "custom:x", area_light_status: false, area_temperature: false }, mockHass());
  const s = d.views[0].strategy;
  assert.deepEqual([s.area_card, s.area_light_status, s.area_temperature], ["custom:x", false, false]);
});

test("Kartentypen: Grundeinstellungen je Typ (card_options) gelten für alle Karten des Typs", async () => {
  const tile = { type: "tile", entity: "light.kueche", features: [{ type: "light-brightness" }] };
  const opts = { light: { type: "tile", vertical: true, features: [], entity: "light.x", name: "Licht" } };
  // Optionen ergänzen die Karte, Entität bleibt die der Karte
  assert.deepEqual(withCardType(undefined, "light.kueche", tile, undefined, opts),
    { type: "tile", entity: "light.kueche", features: [], vertical: true, name: "Licht" });
  // Optionen für einen anderen Kartentyp werden nicht angewendet (z. B. eigene Karte deinstalliert)
  const forCustom = { light: { type: "custom:mushroom-light-card", show_brightness_control: true } };
  assert.equal(withCardType(undefined, "light.kueche", tile, undefined, forCustom), tile);
  assert.deepEqual(withCardType({ light: "custom:mushroom-light-card" }, "light.kueche", tile, undefined, forCustom),
    { type: "custom:mushroom-light-card", entity: "light.kueche", show_brightness_control: true });
  // Ansichten wenden sie an – auch ohne card_types
  const hass = mockHass();
  const lv = await LightViewStrategy.generate({ card_options: opts }, hass);
  const lights = lv.sections.flatMap((s) => s.cards).filter((c) => c.entity?.startsWith("light."));
  assert.ok(lights.length && lights.every((c) => c.vertical === true && c.name === "Licht"));
  const room = await HomeAreaViewStrategy.generate({ area: "kueche", card_options: opts }, hass);
  assert.ok(room.sections.flatMap((s) => s.cards).filter((c) => c.entity?.startsWith("light.")).every((c) => c.vertical));
  const ov = await HomeOverviewViewStrategy.generate(
    { favorite_entities: ["light.kueche"], card_options: opts }, hass);
  assert.ok(cardsOf(ov).some((c) => c.entity === "light.kueche" && c.vertical));
  // Dashboard reicht card_options an alle Ansichten mit card_types weiter
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended", card_options: opts }, hass);
  assert.ok(d.views.every((v) => v.strategy.card_options === opts));
});

test("Bereichsseite: window_sensors – Fenstersensoren in beiden, nur Klima oder nur Sicherheit", async () => {
  const hass = mockHass();
  const where = async (opt) => {
    const v = await HomeAreaViewStrategy.generate({ area: "bad", window_sensors: opt }, hass);
    const ids = (key) => v.sections.find((s) => s.cards[0].icon === SUMMARY_META[key].icon)
      ?.cards.slice(1).map((c) => c.entity) ?? [];
    const inDevices = v.sections.some((s) => s.cards[0].icon !== SUMMARY_META.climate.icon
      && s.cards[0].icon !== SUMMARY_META.security.icon && s.cards.some((c) => c.entity === "binary_sensor.bad_fenster"));
    return [ids("climate").includes("binary_sensor.bad_fenster"), ids("security").includes("binary_sensor.bad_fenster"), inDevices];
  };
  assert.deepEqual(await where(undefined), [true, true, false]);
  assert.deepEqual(await where("climate"), [true, false, false]);
  assert.deepEqual(await where("security"), [false, true, false]);
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended", window_sensors: "climate" }, hass);
  assert.ok(d.views.filter((v) => v.strategy.area).every((v) => v.strategy.window_sensors === "climate"));
});

test("Übersicht: area_card_options – Grundeinstellungen der Bereichskacheln", async () => {
  const hass = mockHass();
  const of = (v, area) => cardsOf(v).filter((c) => c.area === area);
  const opts = { type: "area", display_type: "picture", navigation_path: "x", area: "falsch",
    tap_action: { action: "none" }, visibility: [] };
  const v = await HomeOverviewViewStrategy.generate({ area_card_options: opts }, hass);
  const [on, off] = of(v, "kueche");
  // Optionen gelten für beide Varianten; Bereich, Tippen-Aktion, Sichtbarkeit und Lichtfarbe bleiben
  assert.equal(on.display_type, "picture"); assert.equal(off.display_type, "picture");
  assert.equal(on.area, "kueche"); assert.equal(on.tap_action.navigation_path, "kueche");
  assert.equal(on.color, "amber"); assert.ok(on.visibility.length && off.visibility.length);
  // Optionen einer anderen Karte werden nicht angewendet
  const other = await HomeOverviewViewStrategy.generate({ area_card_options: { type: "custom:x", foo: 1 } }, hass);
  assert.ok(of(other, "kueche").every((c) => c.foo === undefined));
  const plus = await HomeOverviewViewStrategy.generate(
    { area_card: "custom:area-card-plus", area_card_options: { type: "custom:area-card-plus", design: "V2" } }, hass);
  assert.deepEqual(of(plus, "kueche"), [{ design: "V2", type: "custom:area-card-plus", area: "kueche",
    tap_action: { action: "navigate", navigation_path: "kueche" } }]);
  const d = await DashboardExtendedStrategy.generate({ type: "custom:dashboard-extended", area_card_options: opts }, hass);
  assert.equal(d.views[0].strategy.area_card_options, opts);
});

test("areaTileCards: extended_window_status – aggregierter Sensor als Entität, Fenstername als Name", async () => {
  const setup = (wings) => {
    const h = mockHass();
    h.entities["binary_sensor.bad_fenster"] = { ...h.entities["binary_sensor.bad_fenster"],
      platform: "extended_window_status", device_id: "dev_b" };
    h.states["binary_sensor.bad_fenster"] = { ...h.states["binary_sensor.bad_fenster"], state: "off",
      attributes: { device_class: "window", friendly_name: "Fenster Bad" } };
    h.entities["sensor.bad_status"] = { device_id: "dev_b", platform: "extended_window_status",
      translation_key: "extended_window_status" };
    h.states["sensor.bad_status"] = { state: "tilted", attributes: { device_class: "enum" } };
    for (const [id, name] of wings) {
      h.entities[id] = { device_id: "dev_b", platform: "extended_window_status", translation_key: "wing_state", name };
      h.states[id] = { state: "closed", attributes: { device_class: "enum" } };
    }
    return h;
  };

  // Einflügelig und mehrflügelig: gleiche Kachel mit dem aggregierten Status-Sensor
  for (const wings of [[], [["sensor.f_l", "left"], ["sensor.f_r", "right"]]]) {
    const [c] = areaTileCards(setup(wings), "binary_sensor.bad_fenster");
    assert.equal(c.type, "tile");
    assert.equal(c.entity, "sensor.bad_status", "Entität = aggregierter Sensor, nicht ein Flügelsensor");
    assert.equal(c.name, "Fenster Bad");
    assert.equal(c.state_content, undefined);
  }

  // Fallback: kein aggregierter Sensor → binary_sensor mit window_status
  const hass2 = setup([]);
  delete hass2.entities["sensor.bad_status"];
  const [c2] = areaTileCards(hass2, "binary_sensor.bad_fenster");
  assert.equal(c2.entity, "binary_sensor.bad_fenster");
  assert.equal(c2.state_content, "window_status");
});
