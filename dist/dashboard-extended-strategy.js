/**
 * Dashboard Extended – Dashboard-Strategy für Home Assistant (custom:dashboard-extended)
 *
 * Aufbau nach https://contributors.home-assistant.io/frontend/custom-ui/strategy/ :
 *  - Die Dashboard-Strategy erzeugt nur die Liste der Ansichten; jede Ansicht nutzt eine
 *    View-Strategy und wird erst gebaut, wenn sie geöffnet wird.
 *  - Alle Daten kommen aus hass.areas/devices/entities/floors/states – kein callWS.
 *  - registryDependencies je Strategy, Editor per getConfigElement() (lazy geladen),
 *    Registrierung in window.customStrategies, getCreateSuggestions().
 *
 * Dateien (alle mit derselben ?v=-Version geladen, damit Updates nicht im Cache hängen):
 *  dashboard-extended-strategy.js  Dashboard-Strategy + Registrierung   (diese Datei, Ressource)
 *  home-overview-view.js      View  custom:dashboard-extended-home        Übersicht
 *  home-area-view.js          View  custom:dashboard-extended-area        Raum-Unterseiten
 *  light-view.js              View  custom:dashboard-extended-light       Licht-Seite
 *  security-view.js           View  custom:dashboard-extended-security    Sicherheits-Seite
 *  maintenance-view.js        View  custom:dashboard-extended-maintenance Wartungs-Seite
 *  climate-view.js            View  custom:dashboard-extended-climate     Klima-Seite
 *  media-players-view.js      View  custom:dashboard-extended-media-players Medien-Seite
 *  home-shortcuts.js          Zusammenfassungen/Verknüpfungen (home_shortcuts.ts, home-summaries.ts)
 *  collapsible-card.js        Karte custom:dashboard-extended-collapsible-card (einklappbare Sektionen)
 *  card-types.js              Erkennung passender Karten je Entitätstyp (nur Editor)
 *  dashboard-extended-editor.js    Editor (Willkommensnachricht, Lieblingsgeräte, Zusammenfassungen)
 *  strategy-helpers.js, view-columns-conditions.js                   Helfer
 */
const V = new URL(import.meta.url).search;
const load = (file) => import(new URL(`./${file}${V}`, import.meta.url));

const [{ StrategyBase, localize, VIEW_PATHS, areaViewPath }, { HomeOverviewViewStrategy }, { HomeAreaViewStrategy },
       { LightViewStrategy, LIGHT_VIEW_PATH }, { SecurityViewStrategy, SECURITY_VIEW_PATH },
       { MaintenanceViewStrategy, MAINTENANCE_VIEW_PATH }, { ClimateViewStrategy, CLIMATE_VIEW_PATH },
       { MediaPlayersViewStrategy, MEDIA_PLAYERS_VIEW_PATH },
       { HomeOtherDevicesViewStrategy, OTHER_DEVICES_VIEW_PATH }] =
  await Promise.all([
    load("strategy-helpers.js"),
    load("home-overview-view.js"),
    load("home-area-view.js"),
    load("light-view.js"),
    load("security-view.js"),
    load("maintenance-view.js"),
    load("climate-view.js"),
    load("media-players-view.js"),
    load("home-other-devices-view.js"),
  ]);
const { t } = await load("i18n.js");

export const STRATEGY_TYPE = "dashboard-extended";
export const VIEW_TYPES = {
  home: `${STRATEGY_TYPE}-home`,
  area: `${STRATEGY_TYPE}-area`,
  light: `${STRATEGY_TYPE}-light`,
  security: `${STRATEGY_TYPE}-security`,
  maintenance: `${STRATEGY_TYPE}-maintenance`,
  climate: `${STRATEGY_TYPE}-climate`,
  mediaPlayers: `${STRATEGY_TYPE}-media-players`,
  otherDevices: `${STRATEGY_TYPE}-other-devices`,
};

/** hass des Frontends (für Texte außerhalb von generate, z. B. die Registrierung). */
const currentHass = () => globalThis.document?.querySelector("home-assistant")?.hass;

export class DashboardExtendedStrategy extends StrategyBase {
  // Die Ansichten-Liste hängt nur von den Bereichen ab; Inhalte erzeugen die View-Strategies.
  static registryDependencies = ["areas"];

  static getCreateSuggestions(hass) {
    return { title: t(hass ?? currentHass(), "strategy_suggestion"), icon: "mdi:home-floor-1" };
  }

  static async getConfigElement() {
    const { EDITOR_TAG } = await load("dashboard-extended-editor.js");
    return document.createElement(EDITOR_TAG);
  }

  static async generate(config, hass) {
    return {
      views: [
        {
          title: localize(hass, "panel.home"),
          path: VIEW_PATHS.home,
          icon: "mdi:home",
          strategy: {
            type: `custom:${VIEW_TYPES.home}`,
            favorite_entities: config.favorite_entities,
            hide_welcome_message: config.hide_welcome_message,
            hide_suggested_entities: config.hide_suggested_entities,
            hide_other_devices: config.hide_other_devices,
            shortcuts: config.shortcuts,
            weather_entity: config.weather_entity,
            weather_card: config.weather_card, weather_card_options: config.weather_card_options,
            card_types: config.card_types, card_options: config.card_options,
            custom_sections: config.custom_sections,
            area_card: config.area_card,
            area_light_status: config.area_light_status,
            area_temperature: config.area_temperature,
            area_card_options: config.area_card_options,
            // aktive Warnungen der Sicherheitsseite (wie ha-panel-home → security alert_entities)
            alert_entities: config.security?.alert_entities,
          },
        },
        {
          title: localize(hass, "panel.light"),
          path: LIGHT_VIEW_PATH,
          icon: "mdi:lamps",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.light}`, card_types: config.card_types, card_options: config.card_options },
        },
        {
          title: localize(hass, "panel.climate"),
          path: CLIMATE_VIEW_PATH,
          icon: "mdi:home-thermometer",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.climate}`, card_types: config.card_types, card_options: config.card_options },
        },
        {
          title: localize(hass, "panel.security"),
          path: SECURITY_VIEW_PATH,
          icon: "mdi:security",
          subview: true,
          // Optionen wie SecurityFrontendSystemData (Favoriten, Warnungen)
          strategy: {
            type: `custom:${VIEW_TYPES.security}`,
            favorite_entities: config.security?.favorite_entities,
            alert_entities: config.security?.alert_entities,
            card_types: config.card_types, card_options: config.card_options,
          },
        },
        {
          title: localize(hass, "panel.maintenance"),
          path: MAINTENANCE_VIEW_PATH,
          icon: "mdi:wrench",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.maintenance}`, card_types: config.card_types, card_options: config.card_options,
            battery_notes_days: config.battery_notes_days },
        },
        {
          title: localize(hass, "ui.panel.lovelace.strategy.home.summary_list.media_players"),
          path: MEDIA_PLAYERS_VIEW_PATH,
          icon: "mdi:multimedia",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.mediaPlayers}`, card_types: config.card_types, card_options: config.card_options },
        },
        ...Object.values(hass.areas).map((area) => ({
          title: area.name,
          path: areaViewPath(area.area_id),
          icon: area.icon || "mdi:home",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.area}`, area: area.area_id,
                      card_types: config.card_types, card_options: config.card_options,
                      window_sensors: config.window_sensors },
        })),
        {
          title: localize(hass, "ui.panel.lovelace.strategy.home.devices"),
          path: OTHER_DEVICES_VIEW_PATH,
          icon: "mdi:devices",
          subview: true,
          strategy: { type: `custom:${VIEW_TYPES.otherDevices}`, card_types: config.card_types, card_options: config.card_options },
        },
      ],
    };
  }
}

// ── Registrierung (nur im Browser) ──────────────────────────────────────────
if (globalThis.customElements) {
  const define = (tag, cls) => customElements.get(tag) || customElements.define(tag, cls);
  define(`ll-strategy-view-${VIEW_TYPES.home}`, HomeOverviewViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.area}`, HomeAreaViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.light}`, LightViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.security}`, SecurityViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.maintenance}`, MaintenanceViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.climate}`, ClimateViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.mediaPlayers}`, MediaPlayersViewStrategy);
  define(`ll-strategy-view-${VIEW_TYPES.otherDevices}`, HomeOtherDevicesViewStrategy);
  define(`ll-strategy-dashboard-${STRATEGY_TYPE}`, DashboardExtendedStrategy);
  const { CollapsibleCard, COLLAPSIBLE_CARD_TAG } = await load("collapsible-card.js");
  define(COLLAPSIBLE_CARD_TAG, CollapsibleCard);

  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some((s) => s.type === STRATEGY_TYPE)) {
    window.customStrategies.push({
      type: STRATEGY_TYPE,
      strategyType: "dashboard",
      name: t(currentHass(), "strategy_name"),
      description: t(currentHass(), "strategy_description"),
      documentationURL: "https://github.com/mhelff/ha-dashboard-extended",
    });
  }
}
