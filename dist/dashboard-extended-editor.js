/**
 * Config-Editor der Dashboard-Strategy custom:dashboard-extended
 * (Nachbau von src/panels/home/dialogs/dialog-edit-home.ts + components/entity/ha-favorites-editor.ts)
 *
 * Wird erst geladen, wenn der Bearbeiten-Dialog geöffnet wird (getConfigElement()).
 * ha-favorites-editor selbst ist nur im Home-Panel-Chunk enthalten, daher aus den
 * immer registrierten Basiskomponenten zusammengesetzt.
 */
export const EDITOR_TAG = "dashboard-extended-strategy-editor";

const V = new URL(import.meta.url).search;
const { resolveShortcutItems, SUMMARY_META, CALENDAR_META, summaryLabel, navigationPathInfo } =
  await import(new URL(`./home-shortcuts.js${V}`, import.meta.url));

const { detectCardsByDomain, detectAreaCards, builtinName, BUILTIN_CARDS } = await import(new URL(`./card-types.js${V}`, import.meta.url));
const { t, localize } = await import(new URL(`./i18n.js${V}`, import.meta.url));
const { withCardType, CARD_ENTITY_KEYS, computeDomain, entityName, calendarColors } = await import(new URL(`./strategy-helpers.js${V}`, import.meta.url));
const { areaCards, AREA_FIXED_KEYS, weatherCard } = await import(new URL(`./home-overview-view.js${V}`, import.meta.url));

const pick = (obj, keys) => Object.fromEntries([...keys].filter((k) => k in obj).map((k) => [k, obj[k]]));

/** Karte des Originals je Typ (sonst tile), wie in den Ansichten. */
const ORIGINAL_CARD = { media_player: "media-control", camera: "picture-entity" };

const deepEqual = (a, b) => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
};

/**
 * HAs Karteneditor (hui-card-element-editor, wie im Dialog „Karte bearbeiten“) ist nur in einem
 * Editor-Chunk enthalten. Der Editor der Stapelkarte bindet ihn ein; dessen Laden registriert ihn.
 */
let cardEditorLoaded;
const loadCardEditor = () => (cardEditorLoaded ??= (async () => {
  if (customElements.get("hui-card-element-editor")) return;
  const helpers = await window.loadCardHelpers();
  helpers.createCardElement({ type: "vertical-stack", cards: [] });
  await customElements.whenDefined("hui-vertical-stack-card");
  await customElements.get("hui-vertical-stack-card").getConfigElement();
  await customElements.whenDefined("hui-card-element-editor");
})());

const MDI_PENCIL = "M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z";

/** computeCssColor: Theme-Farbnamen → CSS-Variable, sonst unverändert. */
const cssColor = (color) => (/^[a-z-]+$/.test(color) ? `var(--${color}-color)` : color);

const MDI_DRAG   = "M21,11H3V9H21V11M21,13H3V15H21V13Z";
const MDI_DELETE = "M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z";
const MDI_ARROW_UP   = "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z";
const MDI_ARROW_DOWN = "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z";

const EDITOR_STYLE = `
  :host { display:block; }
  ha-alert { display:block; margin-bottom:var(--ha-space-4,16px); }
  ha-alert a { color:var(--primary-color); }
  ha-expansion-panel {
    display:block;
    --expansion-panel-content-padding:0;
    border-radius:var(--ha-border-radius-md,12px);
    --ha-card-border-radius:var(--ha-border-radius-md,12px);
  }
  .expansion-content { padding:var(--ha-space-3,12px); }
  ha-form { display:block; }
  .favorites { display:block; margin-top:var(--ha-space-2,8px); margin-bottom:var(--ha-space-4,16px); }
  .field-label { margin:0 0 var(--ha-space-1,4px) 0; font-size:14px; color:var(--primary-text-color); }
  .favorites-list { display:flex; flex-direction:column; }
  .favorite-row { display:flex; align-items:center; gap:var(--ha-space-2,8px); }
  .favorite-content { flex:1; min-width:0; }
  .handle { cursor:grab; color:var(--secondary-text-color); flex-shrink:0; display:flex; align-items:center; }
  ha-entity-picker { display:block; padding-top:var(--ha-space-2,8px); }
  ha-settings-row {
    padding:0; gap:var(--ha-space-3,12px); min-height:40px;
    --settings-row-prefix-display:contents;
    --settings-row-content-display:contents;
    --settings-row-body-padding-top:var(--ha-space-1,4px);
    --settings-row-body-padding-bottom:var(--ha-space-1,4px);
  }
  state-badge { flex-shrink:0; width:24px; height:24px; --state-icon-color:var(--secondary-text-color); }
  [slot="heading"], [slot="description"] { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  ha-icon-button { --ha-icon-button-size:40px; }
  ha-expansion-panel + ha-expansion-panel { margin-top:var(--ha-space-2,8px); }
  .shortcut-list { display:flex; flex-direction:column; }
  .shortcut-row { display:flex; align-items:center; gap:var(--ha-space-2,8px); }
  .shortcut-row ha-settings-row { flex:1; min-width:0; }
  .shortcut-row ha-icon[slot="prefix"] { --mdc-icon-size:24px; flex-shrink:0; }
  ha-navigation-picker { display:block; padding-top:var(--ha-space-2,8px); }
  .card-types-hint { margin:0 0 var(--ha-space-3,12px) 0; color:var(--secondary-text-color); font-size:14px; }
  #card-types { display:flex; flex-direction:column; gap:var(--ha-space-2,8px); }
  #card-types ha-expansion-panel + ha-expansion-panel { margin-top:0; }
  .card-config { margin-top:var(--ha-space-4,16px); }
  .card-config-dialog { display:block; margin-top:var(--ha-space-2,8px); }
  .card-config .card-options-hint { margin:0 0 var(--ha-space-2,8px) 0; color:var(--secondary-text-color); font-size:14px; }
  .card-config .card-preview { position:relative; margin:0 0 var(--ha-space-4,16px) 0; padding:var(--ha-space-2,8px);
    background:var(--primary-background-color); border-radius:var(--ha-border-radius-sm,4px); }
  .card-config .card-preview-label { display:block; margin:0 0 var(--ha-space-2,8px) 0; color:var(--secondary-text-color); font-size:12px; }
  .card-config .card-preview hui-section { display:block; margin:0 auto; max-width:var(--ha-view-sections-column-max-width,500px); }
  .card-config .card-config-actions { display:flex; justify-content:flex-end; margin-top:var(--ha-space-2,8px); }
  .sections-list { display:flex; flex-direction:column; gap:var(--ha-space-2,8px); }
  #sec-add { display:block; margin-top:var(--ha-space-2,8px); }
  .section-actions { display:flex; align-items:center; justify-content:flex-end; gap:var(--ha-space-1,4px); }
  .sec-del { margin-left:var(--ha-space-2,8px); }
`;

export class DashboardExtendedStrategyEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._built = false;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (!this._built) { this._build(); return; }
    if (first) { this._renderAll(); return; }
    this._applyHass();
  }
  get hass() { return this._hass; }

  setConfig(config) {
    const prevFavs = JSON.stringify(this._config?.favorite_entities ?? []);
    const prevShortcuts = JSON.stringify([this._config?.shortcuts ?? [], this._config?.weather_entity]);
    const prevSections = JSON.stringify(this._config?.custom_sections ?? null);
    this._config = { ...config };
    if (!this._built) { this._build(); return; }
    this._syncWelcome();
    this._syncOtherDevices();
    this._renderAreas();
    this._syncCardTypes();
    if (prevFavs !== JSON.stringify(this._config.favorite_entities ?? [])) this._renderList();
    if (prevShortcuts !== JSON.stringify([this._config.shortcuts ?? [], this._config.weather_entity])) this._renderShortcuts();
    if (prevSections !== JSON.stringify(this._config.custom_sections ?? null)) this._renderSections();
  }

  _t(key, args) {
    return localize(this._hass, key, args);
  }

  _favs() { return this._config?.favorite_entities ?? []; }

  _update(patch) {
    const cfg = { ...this._config, ...patch };
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete cfg[k];
    this._config = cfg;
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: cfg }, bubbles: true, composed: true,
    }));
  }

  _setFavs(next) {
    this._update({ favorite_entities: next.length ? next : undefined });
    this._renderList();
    this._syncSuggested();   // disabled-Zustand aktualisieren (Favoriten füllen Plätze)
  }

  // ── Grundgerüst einmalig aufbauen (Expansion-Zustand bleibt erhalten) ──
  _build() {
    if (!this._hass || !this._config) return;
    this._built = true;
    const r = this.shadowRoot;
    r.innerHTML = `
      <style>${EDITOR_STYLE}</style>
      <ha-alert alert-type="info"><span id="hint"></span></ha-alert>
      <ha-expansion-panel outlined expanded>
        <ha-icon slot="leading-icon" icon="mdi:palette-outline"></ha-icon>
        <div class="expansion-content">
          <ha-form id="welcome"></ha-form>
          <div class="favorites">
            <p class="field-label" id="fav-label"></p>
            <ha-sortable handle-selector=".handle"><div class="favorites-list"></div></ha-sortable>
            <ha-entity-picker add-button></ha-entity-picker>
          </div>
          <ha-form id="suggested"></ha-form>
        </div>
      </ha-expansion-panel>
      <ha-expansion-panel outlined expanded id="summaries">
        <ha-icon slot="leading-icon" icon="mdi:view-dashboard-outline"></ha-icon>
        <div class="expansion-content">
          <ha-sortable handle-selector=".handle" id="sc-sortable"><div class="shortcut-list"></div></ha-sortable>
          <ha-navigation-picker id="sc-add"></ha-navigation-picker>
          <ha-entity-picker id="sc-cal" add-button></ha-entity-picker>
        </div>
      </ha-expansion-panel>
      <ha-expansion-panel outlined id="areas-panel">
        <ha-icon slot="leading-icon" icon="mdi:texture-box"></ha-icon>
        <div class="expansion-content">
          <ha-form id="areas"></ha-form>
          <div id="area-card-config"></div>
          <ha-form id="area-pages"></ha-form>
          <ha-form id="other-devices"></ha-form>
        </div>
      </ha-expansion-panel>
      <ha-expansion-panel outlined id="sections-panel">
        <ha-icon slot="leading-icon" icon="mdi:view-grid-plus-outline"></ha-icon>
        <div class="expansion-content">
          <div class="sections-list"></div>
          <ha-button appearance="plain" id="sec-add"></ha-button>
        </div>
      </ha-expansion-panel>
      <ha-expansion-panel outlined id="card-types-panel">
        <ha-icon slot="leading-icon" icon="mdi:card-multiple-outline"></ha-icon>
        <div class="expansion-content">
          <p class="card-types-hint" id="card-types-hint"></p>
          <div id="card-types"></div>
        </div>
      </ha-expansion-panel>
    `;
    // Bereichskacheln der Übersicht: Kartentyp, Lichtstatus, Temperatur
    this._areasPanel = r.querySelector("#areas-panel");
    this._areasForm = r.querySelector("#areas");
    this._areasForm.schema = [];   // echtes Schema nach der Kartenerkennung (_renderAreas)
    this._areasForm.computeLabel = (schema) => t(this._hass, schema.name);
    this._areasForm.computeHelper = (schema) => t(this._hass, `${schema.name}_helper`);
    this._areasForm.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = ev.detail.value ?? {};
      const card = v.area_card && v.area_card !== "area" ? v.area_card : undefined;
      // Standardwerte (eingebaute Karte, Lichtstatus/Temperatur an) werden nicht gespeichert;
      // Grundeinstellungen gehören zur bisherigen Karte
      this._update({
        area_card: card,
        area_light_status: v.area_light_status === false ? false : undefined,
        area_temperature: v.area_temperature === false ? false : undefined,
        ...(card !== this._config.area_card ? { area_card_options: undefined } : {}),
      });
      this._renderAreas();
    });
    this._areasPanel.addEventListener("expanded-changed", (ev) => {
      if (ev.target === this._areasPanel && ev.detail.expanded) this._renderAreaCardEditor();
    });
    // Bereichsseiten: Fenstersensoren unter Klima, Sicherheit oder beiden
    this._areaPagesForm = r.querySelector("#area-pages");
    this._areaPagesForm.schema = [];
    this._areaPagesForm.computeLabel = (schema) => t(this._hass, schema.name);
    this._areaPagesForm.computeHelper = (schema) => t(this._hass, `${schema.name}_helper`);
    this._areaPagesForm.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = ev.detail.value?.window_sensors;
      this._update({ window_sensors: v === "climate" || v === "security" ? v : undefined });
      this._renderAreas();
    });
    this._cardTypesPanel = r.querySelector("#card-types-panel");
    this._cardTypesBox = r.querySelector("#card-types");
    this._ctPanels = new Map();   // je Entitätstyp ein Panel: Kartenauswahl + Karteneditor
    this._panel  = r.querySelector("ha-expansion-panel");
    this._summaryPanel = r.querySelector("#summaries");
    this._scList = r.querySelector(".shortcut-list");
    this._scAdd  = r.querySelector("#sc-add");
    // Erweiterung: Kalender als Eintrag der Zusammenfassungen
    this._scCal  = r.querySelector("#sc-cal");
    this._scCal.includeDomains = ["calendar"];
    this._scCal.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const entity = ev.detail.value;
      if (!entity) return;
      ev.currentTarget.value = "";
      if (this._shortcuts().some((i) => i.type === "calendar" && i.entity === entity)) return;
      this._setShortcuts([...this._shortcuts(), { type: "calendar", entity }]);
    });

    r.querySelector("#sc-sortable").addEventListener("item-moved", (ev) => {
      ev.stopPropagation();
      const { oldIndex, newIndex } = ev.detail;
      const next = [...this._shortcuts()];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      this._setShortcuts(next);
    });
    this._scAdd.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const path = ev.detail.value;
      if (!path) return;
      ev.currentTarget.value = "";
      if (this._shortcuts().some((i) => i.type === "custom" && i.path === path)) return;
      this._setShortcuts([...this._shortcuts(), { type: "custom", path }]);
    });

    this._buildSections();

    // Texte der HA-Seite „Übersicht bearbeiten“ (Fragment „home“) nachladen
    this._hass.loadFragmentTranslation?.("home")
      .then(() => setTimeout(() => this._renderAll(), 0))
      .catch(() => {});
    this._form   = r.querySelector("#welcome");
    this._list   = r.querySelector(".favorites-list");
    this._picker = r.querySelector("ha-entity-picker");

    this._form.schema = [{ name: "show_welcome_message", selector: { boolean: {} } }];
    this._form.computeLabel  = () => this._t("ui.panel.home.editor.welcome_message");
    this._form.computeHelper = () => this._t("ui.panel.home.editor.welcome_message_helper");
    this._form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const show = ev.detail.value.show_welcome_message;
      this._update({ hide_welcome_message: show ? undefined : true });
      this._syncWelcome();
    });

    this._otherDevicesForm = r.querySelector("#other-devices");
    this._otherDevicesForm.schema = [{ name: "other_devices", selector: { boolean: {} } }];
    this._otherDevicesForm.computeLabel  = () => t(this._hass, "other_devices");
    this._otherDevicesForm.computeHelper = () => t(this._hass, "other_devices_helper");
    this._otherDevicesForm.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const show = ev.detail.value.other_devices;
      this._update({ hide_other_devices: show ? undefined : true });
      this._syncOtherDevices();
    });

    // „Vorgeschlagene Entitäten" – wie original: show_suggested_entities (invertiertes hide_suggested_entities)
    this._suggestedForm = r.querySelector("#suggested");
    this._suggestedForm.schema = [];   // wird in _syncSuggested gesetzt (disabled hängt von Favoritenzahl ab)
    this._suggestedForm.computeLabel  = () => this._t("ui.panel.home.editor.suggested_entities");
    this._suggestedForm.computeHelper = () => {
      const full = this._favs().reduce((n, id) => n + (computeDomain(id) === "camera" ? 2 : 1), 0) >= 8;
      return this._t(full
        ? "ui.panel.home.editor.suggested_entities_disabled_description"
        : "ui.panel.home.editor.suggested_entities_description");
    };
    this._suggestedForm.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const show = ev.detail.value.show_suggested_entities;
      this._update({ hide_suggested_entities: show ? undefined : true });
      this._syncSuggested();
    });

    r.querySelector("ha-sortable").addEventListener("item-moved", (ev) => {
      ev.stopPropagation();
      const { oldIndex, newIndex } = ev.detail;
      const next = [...this._favs()];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      this._setFavs(next);
    });

    this._picker.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const id = ev.detail.value;
      if (!id) return;
      ev.currentTarget.value = "";
      if (this._favs().includes(id)) return;
      this._setFavs([...this._favs(), id]);
    });

    this._renderAll();
  }

  _renderAll() {
    const r = this.shadowRoot;
    // Hinweis mit Link auf die Bereiche-Seite
    const linkText = this._t("ui.panel.home.editor.areas_page");
    const tpl = this._t("ui.panel.home.editor.areas_hint", { areas_page: "\u0000" });
    const [before, after] = (tpl.includes("\u0000") ? tpl : tpl.replace("{areas_page}", "\u0000")).split("\u0000");
    const hint = r.querySelector("#hint");
    hint.textContent = "";
    const a = document.createElement("a");
    a.href = "/config/areas?historyBack=1";
    a.textContent = linkText;
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      history.pushState(null, "", a.getAttribute("href"));
      window.dispatchEvent(new CustomEvent("location-changed"));
    });
    hint.append(before ?? "", a, after ?? "");

    this._panel.header    = this._t("ui.panel.home.editor.personalize");
    this._panel.secondary = this._t("ui.panel.home.editor.personalize_description");
    r.querySelector("#fav-label").textContent =
      this._t("ui.panel.lovelace.editor.strategy.home.favorite_entities");
    this._picker.addButtonLabel =
      this._t("ui.panel.lovelace.editor.strategy.home.add_favorite_entity");

    this._summaryPanel.header = this._t("ui.panel.home.editor.summaries");
    this._summaryPanel.secondary = this._t("ui.panel.home.editor.summaries_description");
    this._scAdd.addButtonLabel = this._t("ui.panel.home.editor.add_custom_shortcut");
    this._scCal.addButtonLabel = t(this._hass, "add_calendar");

    this._secPanel.header = t(this._hass, "sections_title");
    this._secPanel.secondary = t(this._hass, "sections_description");
    this._secAdd.textContent = t(this._hass, "section_add");

    this._areasPanel.header = this._t("ui.panel.lovelace.strategy.home.areas");
    this._areasPanel.secondary = t(this._hass, "areas_description");
    this._cardTypesPanel.header = t(this._hass, "card_types");
    this._cardTypesPanel.secondary = t(this._hass, "card_types_description");

    this._applyHass();
    this._syncWelcome();
    this._syncOtherDevices();
    this._syncSuggested();
    this._renderAreas();
    this._renderList();
    this._renderShortcuts();
    this._renderSections();
    this._renderCardTypes();
  }

  // ── Kartentypen je Entitätstyp ───────────────────────────────────────────
  _domainName(domain) {
    return this._t(`component.${domain}.title`) ?? domain;   // Integrationsname aus HA, sonst die Domain
  }

  /** Typen, die die Strategie anzeigt: sichtbare Entitäten mit Zustand, die einem Bereich zugeordnet sind. */
  _shownDomains() {
    const h = this._hass;
    const domains = new Set();
    for (const [id, entry] of Object.entries(h.entities ?? {})) {
      if (entry.hidden || !h.states[id]) continue;
      const area = entry.area_id || (entry.device_id && h.devices?.[entry.device_id]?.area_id);
      if (area) domains.add(id.split(".")[0]);
    }
    for (const id of this._config?.favorite_entities ?? []) domains.add(id.split(".")[0]);
    return [...domains].sort((a, b) => this._domainName(a).localeCompare(this._domainName(b)));
  }

  async _renderCardTypes() {
    const hint = this.shadowRoot.querySelector("#card-types-hint");
    if (!this._cardsByDomain) {
      hint.textContent = `${this._t("ui.common.loading")}\u2026`;
      if (!this._detecting) {
        this._detecting = detectCardsByDomain(this._hass, this._shownDomains()).then((res) => {
          this._cardsByDomain = res;
          this._renderCardTypes();
        });
      }
      return;
    }
    hint.textContent = t(this._hass, "card_types_hint");
    this._cardTypesBox.replaceChildren(...Object.entries(this._cardsByDomain)
      .map(([domain, cards]) => this._cardTypePanel(domain, cards)));
    this._syncCardTypes();
  }

  /** Werte der Kartenauswahl; „original“ steht für die Karte des Originals (ha-select zeigt "" leer an). */
  _domainCardOptions(domain, cards) {
    return [
      { value: "original", label: `${this._t("ui.common.default")} `
        + `(${builtinName(this._hass, ORIGINAL_CARD[domain] ?? "tile")})` },
      ...cards.map((c) => ({ value: c.type, label: c.type.includes("#") || c.preset ? c.name
        : c.type.startsWith("custom:") ? `${c.name} (${c.type.slice(7)})` : `${c.name} (${c.type})` })),
    ];
  }

  /**
   * Panel eines Entitätstyps: Kartenauswahl und darunter der Editor der gewählten Karte
   * (hui-card-element-editor wie in „Karte bearbeiten“), erst beim Aufklappen geladen.
   */
  _cardTypePanel(domain, cards) {
    let panel = this._ctPanels.get(domain);
    if (panel) return panel;
    panel = document.createElement("ha-expansion-panel");
    panel.outlined = true;
    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.schema = [{ name: "type", selector: { select: { mode: "dropdown",
      options: this._domainCardOptions(domain, cards) } } }];
    form.computeLabel = () => t(this._hass, "card_type");
    form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const type = ev.detail.value?.type;
      this._setCardType(domain, type && type !== "original" ? type : "");
    });
    const box = document.createElement("div");
    box.className = "card-config-host";
    panel.append(form, box);
    panel.addEventListener("expanded-changed", (ev) => {
      if (ev.target === panel && ev.detail.expanded) this._renderCardEditor(domain);
    });
    Object.assign(panel, { _form: form, _box: box, _cards: cards });
    this._ctPanels.set(domain, panel);
    return panel;
  }

  _syncCardTypes() {
    for (const [domain, panel] of this._ctPanels ?? []) {
      const type = this._config.card_types?.[domain] || "original";
      const label = this._domainCardOptions(domain, panel._cards).find((o) => o.value === type)?.label ?? type;
      panel.header = this._domainName(domain);
      panel.secondary = this._config.card_options?.[domain]
        ? `${label} \u00b7 ${t(this._hass, "card_options_customized")}` : label;
      panel._form.hass = this._hass;
      panel._form.data = { type };
    }
  }

  _setCardType(domain, type) {
    if ((this._config.card_types?.[domain] ?? "") === type) return;
    const types = { ...(this._config.card_types ?? {}) };
    if (type) types[domain] = type; else delete types[domain];
    // Grundeinstellungen gehören zur bisherigen Karte
    const options = { ...(this._config.card_options ?? {}) };
    delete options[domain];
    this._update({
      card_types: Object.keys(types).length ? types : undefined,
      card_options: Object.keys(options).length ? options : undefined,
    });
    this._syncCardTypes();
    const panel = this._ctPanels.get(domain);
    if (panel?.expanded) this._renderCardEditor(domain);
  }

  /** Beispiel-Entität des Typs (wie _shownDomains, bevorzugt ohne Entitätskategorie), damit der Karteneditor eine echte Entität zeigt. */
  _sampleEntity(domain) {
    const h = this._hass;
    const candidates = Object.entries(h.entities ?? {}).filter(([id, entry]) =>
      id.startsWith(`${domain}.`) && !entry.hidden && h.states[id]
      && (entry.area_id || (entry.device_id && h.devices?.[entry.device_id]?.area_id)));
    const found = candidates.find(([, entry]) => !entry.entity_category) ?? candidates[0];
    if (found) return found[0];
    return (this._config.favorite_entities ?? []).find((id) => id.startsWith(`${domain}.`))
      ?? Object.keys(h.states).find((id) => id.startsWith(`${domain}.`));
  }

  /** Karte, die die Strategie für die Beispiel-Entität ohne Grundeinstellungen erzeugt. */
  _baseCard(domain) {
    const id = this._sampleEntity(domain);
    return withCardType(this._config.card_types, id,
      { type: ORIGINAL_CARD[domain] ?? "tile", entity: id }, this._hass);
  }

  async _renderCardEditor(domain) {
    const panel = this._ctPanels.get(domain);
    const base = this._baseCard(domain);
    const options = this._config.card_options?.[domain];
    const value = options?.type === base.type ? { ...base, ...options, type: base.type } : base;
    if (!panel._ce) {
      panel._ce = this._cardConfigEditor("card_options_hint",
        (config, initial) => { if (!initial) this._setCardOptions(domain, config); });
      panel._box.append(panel._ce.box);
    }
    await panel._ce.setValue(value);
  }

  /**
   * Karteneditor wie im Dialog „Karte bearbeiten“ (hui-dialog-edit-card.ts): Vorschau als
   * hui-section mit preview und nur dieser Karte (die Ansichten sind Sections, so stimmt die
   * Größe), optional ein Hinweis, hui-card-element-editor und der Umschalter zum Code-Editor.
   * onChange(config, initial) bekommt jede geänderte Konfiguration; initial = true für
   * Änderungen, die der Karteneditor beim Laden selbst macht (Standardwerte ergänzen), nicht
   * der Benutzer.
   */
  _cardConfigEditor(hintKey, onChange) {
    const box = document.createElement("div");
    box.className = "card-config";
    // Ereignisse des Karteneditors nicht an den Dashboard-Dialog durchreichen
    for (const name of ["config-changed", "value-changed", "GUImode-changed"]) {
      box.addEventListener(name, (ev) => ev.stopPropagation());
    }
    const preview = document.createElement("div");
    preview.className = "card-preview";
    const previewLabel = document.createElement("span");
    previewLabel.className = "card-preview-label";
    const section = document.createElement("hui-section");
    section.preview = true;
    preview.append(previewLabel, section);
    const hint = document.createElement("p");
    hint.className = "card-options-hint";
    hint.hidden = !hintKey;
    const editor = document.createElement("hui-card-element-editor");
    const actions = document.createElement("div");
    actions.className = "card-config-actions";
    const toggle = document.createElement("ha-button");
    toggle.appearance = "plain";
    toggle.size = "small";
    toggle.addEventListener("click", () => editor.toggleMode());
    actions.append(toggle);
    box.append(preview, hint, editor, actions);

    let settling = false;
    const ce = {
      box,
      showPreview: (config) => {
        section.hass = this._hass;
        section.config = { type: "grid", cards: [config] };
      },
      sync: () => {
        if (hintKey) hint.textContent = t(this._hass, hintKey);
        previewLabel.textContent = this._t("ui.panel.lovelace.editor.edit_section.preview");
        section.hass = this._hass;
        editor.hass = this._hass;
        toggle.textContent = this._t(editor.GUImode === false
          ? "ui.panel.lovelace.editor.edit_card.show_visual_editor"
          : "ui.panel.lovelace.editor.edit_card.show_code_editor");
      },
      setValue: async (value) => {
        settling = true;
        await loadCardEditor();
        editor.hass = this._hass;
        editor.value = value;
        ce.showPreview(value);
        ce.sync();
        setTimeout(() => { settling = false; }, 800);
      },
    };
    editor.addEventListener("config-changed", (ev) => {
      ev.stopPropagation();
      if (!ev.detail?.config) return;
      ce.showPreview(ev.detail.config);
      onChange(ev.detail.config, settling);
    });
    editor.addEventListener("GUImode-changed", () => ce.sync());
    (this._cardEditors ??= new Set()).add(ce);
    return ce;
  }

  /** Nur Abweichungen von der erzeugten Karte speichern, ohne entitätsbezogene Schlüssel. */
  _setCardOptions(domain, config) {
    const base = this._baseCard(domain);
    if (config.type !== base.type) return;   // Typwechsel nur über die Auswahl
    const changed = Object.fromEntries(Object.entries(config)
      .filter(([k, v]) => !CARD_ENTITY_KEYS.has(k) && !deepEqual(v, base[k])));
    const next = Object.keys(changed).length ? { type: base.type, ...changed } : undefined;
    if (deepEqual(next, this._config.card_options?.[domain])) return;
    const all = { ...(this._config.card_options ?? {}) };
    if (next) all[domain] = next; else delete all[domain];
    this._update({ card_options: Object.keys(all).length ? all : undefined });
    this._syncCardTypes();
  }

  // ── Zusammenfassungen (home-shortcuts-editor.ts) ─────────────────────────
  _shortcuts() { return resolveShortcutItems(this._config?.shortcuts); }

  _setShortcuts(next) {
    this._update({ shortcuts: next });
    this._renderShortcuts();
  }

  _renderShortcuts() {
    const items = this._shortcuts();
    // Kalenderfarben einmal je Kalender-Auswahl holen (wie in der Übersicht)
    const calIds = items.filter((i) => i.type === "calendar").map((i) => i.entity);
    const calKey = calIds.join(",");
    if (calKey !== this._calColorsKey) {
      this._calColorsKey = calKey;
      calendarColors(this._hass, calIds).then((c) => {
        if (this._calColorsKey !== calKey) return;
        this._calColors = c;
        this._renderShortcuts();
      });
    }
    this._scAdd.excludePaths = items.filter((i) => i.type === "custom").map((i) => i.path);
    this._scCal.excludeEntities = items.filter((i) => i.type === "calendar").map((i) => i.entity);
    this._scList.textContent = "";
    items.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "shortcut-row";
      const handle = document.createElement("div");
      handle.className = "handle";
      const hIcon = document.createElement("ha-svg-icon");
      hIcon.path = MDI_DRAG;
      handle.append(hIcon);

      const settings = document.createElement("ha-settings-row");
      settings.setAttribute("slim", "");
      const icon = document.createElement("ha-icon");
      icon.slot = "prefix";
      const heading = document.createElement("span");
      heading.slot = "heading";

      if (item.type === "summary") {
        const meta = SUMMARY_META[item.key];
        icon.icon = meta.icon;
        icon.style.color = cssColor(meta.color);
        heading.textContent = summaryLabel(this._hass, item.key);
        const sw = document.createElement("ha-switch");
        sw.checked = !item.hidden;
        sw.addEventListener("change", () => {
          this._setShortcuts(this._shortcuts().map((i) =>
            i.type === "summary" && i.key === item.key
              ? { ...i, hidden: sw.checked ? undefined : true } : i));
        });
        // Einträge mit eigenen Einstellungen: Stift vor dem Schalter öffnet den Dialog
        const editFn = { weather: () => this._editWeather(), maintenance: () => this._editMaintenance() }[item.key];
        const extra = [];
        if (item.key === "weather") {
          // zweite Zeile zeigt die verwendete Wetter-Entität
          const desc = document.createElement("span");
          desc.slot = "description";
          const id = this._config.weather_entity || this._autoWeatherEntity();
          desc.textContent = this._config.weather_entity
            ? this._weatherEntityName(id)
            : `${this._t("ui.common.default")} (${this._weatherEntityName(id)})`;
          extra.push(desc);
        }
        if (editFn) {
          const edit = document.createElement("ha-icon-button");
          edit.path = MDI_PENCIL;
          edit.label = this._t("ui.common.edit");
          edit.addEventListener("click", editFn);
          extra.push(edit);
        }
        settings.append(icon, heading, ...extra, sw);
      } else if (item.type === "calendar") {
        // Kalender: Name, darunter das Ziel (Standard: „Kalender“); Stift = Ziel, Mülleimer = löschen
        icon.icon = this._hass.entities?.[item.entity]?.icon || CALENDAR_META.icon;
        icon.style.color = this._calColors?.[item.entity] ?? "var(--state-calendar-active-color)";
        heading.textContent = entityName(this._hass, item.entity);
        const desc = document.createElement("span");
        desc.slot = "description";
        desc.textContent = item.path
          ? navigationPathInfo(this._hass, item.path).label || item.path
          : this._t("panel.calendar");
        const edit = document.createElement("ha-icon-button");
        edit.path = MDI_PENCIL;
        edit.label = this._t("ui.common.edit");
        edit.addEventListener("click", () => this._editCalendar(index));
        const del = document.createElement("ha-icon-button");
        del.path = MDI_DELETE;
        del.label = this._t("ui.common.delete");
        del.addEventListener("click", () => {
          const next = [...this._shortcuts()];
          next.splice(index, 1);
          this._setShortcuts(next);
        });
        settings.append(icon, heading, desc, edit, del);
      } else {
        const info = navigationPathInfo(this._hass, item.path);
        icon.icon = item.icon || info.icon;
        icon.style.color = item.color ? cssColor(item.color) : "var(--primary-color)";
        heading.textContent = item.label || info.label || item.path;
        const edit = document.createElement("ha-icon-button");
        edit.path = MDI_PENCIL;
        edit.label = this._t("ui.common.edit");
        edit.addEventListener("click", () => this._editShortcut(index));
        const del = document.createElement("ha-icon-button");
        del.path = MDI_DELETE;
        del.label = this._t("ui.common.delete");
        del.addEventListener("click", () => {
          const next = [...this._shortcuts()];
          next.splice(index, 1);
          this._setShortcuts(next);
        });
        settings.append(icon, heading, edit, del);
      }
      row.append(handle, settings);
      this._scList.append(row);
    });
  }

  /** Kalender-Eintrag: Ziel beim Tippen (leer = Termine des Kalenders). */
  _editCalendar(index) {
    const item = this._shortcuts()[index];
    if (!item || item.type !== "calendar") return;
    this._summarySettingsDialog({
      title: entityName(this._hass, item.entity),
      schema: [{ name: "path", selector: { navigation: {} } }],
      data: { path: item.path ?? "" },
      computeLabel: () => this._t("ui.panel.home.editor.shortcut.path"),
      computeHelper: () => t(this._hass, "calendar_path_helper"),
      toPatch: (d) => {
        const next = [...this._shortcuts()];
        next[index] = { type: "calendar", entity: item.entity, ...(d.path ? { path: d.path } : {}) };
        return { shortcuts: next };
      },
    });
  }

  /** dialog-edit-shortcut.ts: Navigationspfad, Beschriftung, Symbol, Farbe. */
  _editShortcut(index) {
    const item = this._shortcuts()[index];
    if (!item || item.type !== "custom") return;
    const info = navigationPathInfo(this._hass, item.path);
    let data = { ...item };

    const dialog = document.createElement("ha-dialog");
    dialog.headerTitle = this._t("ui.panel.home.editor.edit_shortcut");
    dialog.setAttribute("width", "small");
    dialog.style.setProperty("--dialog-content-padding", "var(--ha-space-6, 24px)");

    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.data = data;
    form.schema = [
      { name: "path", required: true, selector: { navigation: {} } },
      { name: "label", selector: { text: { placeholder: info.label || "" } } },
      { name: "icon", selector: { icon: { placeholder: info.icon || "mdi:link" } } },
      { name: "color", selector: { ui_color: { default_color: "primary" } } },
    ];
    form.computeLabel = (schema) =>
      this._t(`ui.panel.home.editor.shortcut.${schema.name}`);

    const footer = document.createElement("ha-dialog-footer");
    footer.slot = "footer";
    const cancel = document.createElement("ha-button");
    cancel.setAttribute("appearance", "plain");
    cancel.slot = "secondaryAction";
    cancel.textContent = this._t("ui.common.cancel");
    const save = document.createElement("ha-button");
    save.slot = "primaryAction";
    save.textContent = this._t("ui.common.save");
    save.disabled = true;
    footer.append(cancel, save);

    form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      data = ev.detail.value;
      form.data = data;
      save.disabled = !data.path || JSON.stringify(data) === JSON.stringify(item);
    });
    cancel.addEventListener("click", () => { dialog.open = false; });
    save.addEventListener("click", () => {
      const next = [...this._shortcuts()];
      next[index] = {
        type: "custom", path: data.path,
        label: data.label || undefined, icon: data.icon || undefined, color: data.color || undefined,
      };
      Object.keys(next[index]).forEach((k) => next[index][k] === undefined && delete next[index][k]);
      this._setShortcuts(next);
      dialog.open = false;
    });
    // ha-dialog feuert opened/after-show/closed mit bubbles+composed. Da dieser Dialog im Baum
    // des HA-Editordialogs hängt, würde „closed“ sonst auch den äußeren Dialog schließen.
    for (const type of ["opened", "after-show", "closed"]) {
      dialog.addEventListener(type, (ev) => {
        ev.stopPropagation();
        if (type === "closed" && ev.target === dialog) dialog.remove();
      });
    }

    dialog.append(form, footer);
    // Innerhalb des home-assistant-Baums anhängen: ha-navigation-picker bezieht i18n,
    // Panels und Registries über Lit-Contexts von dort (an document.body bleibt es leer).
    this.shadowRoot.append(dialog);
    dialog.open = true;
  }

  // ── Eigene Sektionen (Erweiterung: custom_sections) ─────────────────────
  /** Kopie der konfigurierten Sektionen (nur Objekte; cards ist immer eine Liste). */
  _sections() {
    const s = this._config?.custom_sections;
    return (Array.isArray(s) ? s : [])
      .filter((x) => x && typeof x === "object")
      .map((x) => ({ ...x, cards: Array.isArray(x.cards) ? [...x.cards] : [] }));
  }

  _setSections(next) {
    // zugeklappt und eingeblendet sind Standard – gespeichert werden nur collapsed/enabled: false
    const clean = next.map(({ title, icon, enabled, collapsible, collapsed, cards, ...rest }) => ({
      ...(title ? { title } : {}), ...(icon ? { icon } : {}),
      ...(enabled === false ? { enabled: false } : {}),
      ...(collapsible ? { collapsible: true, ...(collapsed === false ? { collapsed: false } : {}) } : {}),
      ...rest, cards,
    }));
    this._update({ custom_sections: clean.length ? clean : undefined });
    this._renderSections();
  }

  /** Auswahl für den Kartentyp: eingebaute Karten mit Entität (BUILTIN_CARDS), installierte eigene Karten (window.customCards) und die schon verwendeten. */
  _cardTypeOptions(cards) {
    const seen = new Set();
    const opts = Object.keys(BUILTIN_CARDS).map((type) => ({ value: type, label: `${builtinName(this._hass, type)} (${type})` }));
    for (const c of window.customCards ?? []) {
      const value = `custom:${c.type}`;
      if (seen.has(value)) continue;
      seen.add(value);
      opts.push({ value, label: `${c.name || c.type} (${c.type})` });
    }
    for (const c of cards) {
      if (c.type && !opts.some((o) => o.value === c.type)) opts.push({ value: c.type, label: c.type });
    }
    return opts;
  }

  _buildSections() {
    const r = this.shadowRoot;
    this._secPanel = r.querySelector("#sections-panel");
    this._secList = r.querySelector(".sections-list");
    this._secAdd = r.querySelector("#sec-add");
    this._secPanels = [];
    this._secExpanded = [];
    this._secAdd.addEventListener("click", () => {
      const secs = this._sections();
      this._secExpanded[secs.length] = true;
      this._setSections([...secs, { cards: [] }]);
    });
  }

  /** Panels nur bei geänderter Anzahl neu aufbauen; sonst an Ort und Stelle aktualisieren (Fokus bleibt). */
  _renderSections() {
    if (!this._secList) return;
    const secs = this._sections();
    if (this._secPanels.length !== secs.length) {
      this._secPanels = secs.map((_, i) => this._buildSectionPanel(i));
      this._secList.replaceChildren(...this._secPanels.map((p) => p.panel));
      this._secExpanded.length = secs.length;
    }
    secs.forEach((sec, i) => this._syncSectionPanel(this._secPanels[i], sec, i, secs.length));
  }

  _buildSectionPanel(index) {
    const panel = document.createElement("ha-expansion-panel");
    panel.setAttribute("outlined", "");
    panel.expanded = !!this._secExpanded[index];
    panel.innerHTML = `
      <ha-icon slot="leading-icon"></ha-icon>
      <div class="expansion-content">
        <ha-form class="sec-form"></ha-form>
        <div class="favorites">
          <p class="field-label"></p>
          <ha-sortable handle-selector=".handle"><div class="cards-list"></div></ha-sortable>
          <ha-entity-picker add-button></ha-entity-picker>
        </div>
        <div class="section-actions">
          <ha-icon-button class="sec-up"></ha-icon-button>
          <ha-icon-button class="sec-down"></ha-icon-button>
          <ha-button appearance="plain" variant="danger" class="sec-del"></ha-button>
        </div>
      </div>`;
    const p = {
      panel,
      icon: panel.querySelector("ha-icon"),
      form: panel.querySelector(".sec-form"),
      list: panel.querySelector(".cards-list"),
      add: panel.querySelector("ha-entity-picker"),
      up: panel.querySelector(".sec-up"),
      down: panel.querySelector(".sec-down"),
      del: panel.querySelector(".sec-del"),
    };
    panel.querySelector(".field-label").textContent = t(this._hass, "cards");
    p.add.addButtonLabel = this._t("ui.panel.lovelace.editor.edit_card.add");
    p.up.path = MDI_ARROW_UP;
    p.up.label = t(this._hass, "move_up");
    p.down.path = MDI_ARROW_DOWN;
    p.down.label = t(this._hass, "move_down");
    p.del.textContent = t(this._hass, "section_delete");

    const labels = {
      title: this._t("ui.panel.lovelace.editor.card.generic.title"),
      icon: this._t("ui.panel.lovelace.editor.card.generic.icon"),
      enabled: this._t("ui.dialogs.entity_registry.editor.enabled_label"),
      collapsible: t(this._hass, "collapsible"), collapsed: t(this._hass, "collapsed") };
    const helpers = {
      enabled: t(this._hass, "section_enabled_helper"),
      collapsible: t(this._hass, "collapsible_helper"), collapsed: t(this._hass, "collapsed_helper") };
    p.form.computeLabel = (schema) => labels[schema.name] ?? schema.name;
    p.form.computeHelper = (schema) => helpers[schema.name];

    panel.addEventListener("expanded-changed", (ev) => {
      ev.stopPropagation();
      if (ev.target === panel) this._secExpanded[index] = panel.expanded;
    });
    p.form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = ev.detail.value ?? {};
      const secs = this._sections();
      secs[index] = { ...secs[index], title: v.title, icon: v.icon, enabled: v.enabled,
        collapsible: v.collapsible, collapsed: v.collapsed };
      this._setSections(secs);
    });
    panel.querySelector("ha-sortable").addEventListener("item-moved", (ev) => {
      ev.stopPropagation();
      const { oldIndex, newIndex } = ev.detail;
      const secs = this._sections();
      const [moved] = secs[index].cards.splice(oldIndex, 1);
      secs[index].cards.splice(newIndex, 0, moved);
      this._setSections(secs);
    });
    p.add.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const entity = ev.detail.value;
      if (!entity) return;
      ev.currentTarget.value = "";
      const secs = this._sections();
      secs[index].cards.push({ type: "tile", entity });
      this._setSections(secs);
    });
    const move = (delta) => {
      const secs = this._sections();
      const target = index + delta;
      if (target < 0 || target >= secs.length) return;
      [secs[index], secs[target]] = [secs[target], secs[index]];
      [this._secExpanded[index], this._secExpanded[target]] =
        [this._secExpanded[target], this._secExpanded[index]];
      for (const [i, expanded] of [[index, this._secExpanded[index]], [target, this._secExpanded[target]]]) {
        this._secPanels[i].panel.expanded = !!expanded;
      }
      this._setSections(secs);
    };
    p.up.addEventListener("click", () => move(-1));
    p.down.addEventListener("click", () => move(1));
    p.del.addEventListener("click", () => {
      const secs = this._sections();
      secs.splice(index, 1);
      this._secExpanded.splice(index, 1);
      this._setSections(secs);
    });
    return p;
  }

  _syncSectionPanel(p, sec, index, count) {
    const n = sec.cards.length;
    p.panel.header = sec.title || t(this._hass, "section_n", { n: index + 1 });
    const cardsText = t(this._hass, n === 1 ? "cards_one" : "cards_other", { n });
    p.panel.secondary = sec.enabled === false
      ? `${this._t("ui.dialogs.entity_registry.editor.disabled_label")} \u00b7 ${cardsText}`
      : cardsText;
    p.icon.icon = sec.enabled === false ? "mdi:eye-off-outline" : sec.icon || "mdi:view-grid-plus-outline";
    p.form.hass = this._hass;
    p.form.schema = [
      { name: "title", selector: { text: {} } },
      { name: "icon", selector: { icon: {} } },
      { name: "enabled", selector: { boolean: {} } },
      { name: "collapsible", selector: { boolean: {} } },
      ...(sec.collapsible ? [{ name: "collapsed", selector: { boolean: {} } }] : []),
    ];
    p.form.data = { title: sec.title, icon: sec.icon, enabled: sec.enabled !== false,
      collapsible: !!sec.collapsible, collapsed: sec.collapsed !== false };
    p.add.hass = this._hass;
    p.up.disabled = index === 0;
    p.down.disabled = index === count - 1;
    this._renderCards(p, sec, index);
  }

  _renderCards(p, sec, secIndex) {
    p.list.textContent = "";
    sec.cards.forEach((card, index) => {
      const row = document.createElement("div");
      row.className = "favorite-row";
      const handle = document.createElement("div");
      handle.className = "handle";
      const hIcon = document.createElement("ha-svg-icon");
      hIcon.path = MDI_DRAG;
      handle.append(hIcon);

      const item = document.createElement("ha-settings-row");
      item.className = "favorite-content";
      item.setAttribute("slim", "");
      const typeName = String(card.type ?? "").replace(/^custom:/, "");
      if (card.entity) {
        const badge = document.createElement("state-badge");
        badge.slot = "prefix";
        badge.dataset.entity = card.entity;
        badge.hass = this._hass;
        badge.stateObj = this._hass.states[card.entity];
        item.append(badge);
      } else {
        const icon = document.createElement("ha-icon");
        icon.slot = "prefix";
        icon.icon = "mdi:card-outline";
        item.append(icon);
      }
      const heading = document.createElement("span");
      heading.slot = "heading";
      heading.textContent = card.entity ? this._display(card.entity).primary : typeName;
      const desc = document.createElement("span");
      desc.slot = "description";
      desc.textContent = card.entity ? `${typeName} · ${card.entity}` : t(this._hass, "card_no_entity");
      item.append(heading, desc);

      const edit = document.createElement("ha-icon-button");
      edit.path = MDI_PENCIL;
      edit.label = this._t("ui.common.edit");
      edit.addEventListener("click", () => this._editCard(secIndex, index));
      const del = document.createElement("ha-icon-button");
      del.path = MDI_DELETE;
      del.label = this._t("ui.common.delete");
      del.addEventListener("click", () => {
        const secs = this._sections();
        secs[secIndex].cards.splice(index, 1);
        this._setSections(secs);
      });
      item.append(edit, del);
      row.append(handle, item);
      p.list.append(row);
    });
  }

  /**
   * Karte bearbeiten: Entität und Kartentyp, darunter Vorschau und Editor der Karte (wie „Karte
   * bearbeiten“). Bei Typwechsel bleiben nur Entität und Layout erhalten.
   */
  _editCard(secIndex, index) {
    const card = this._sections()[secIndex]?.cards[index];
    if (!card) return;
    let full = { ...card };
    let data = { entity: card.entity, type: card.type };

    const dialog = document.createElement("ha-dialog");
    dialog.headerTitle = this._t("ui.panel.lovelace.editor.edit_card.header");
    dialog.setAttribute("width", "medium");
    dialog.style.setProperty("--dialog-content-padding", "var(--ha-space-6, 24px)");

    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.data = data;
    form.schema = [
      { name: "entity", selector: { entity: {} } },
      { name: "type", required: true, selector: { select: {
        mode: "dropdown", custom_value: true,
        options: this._cardTypeOptions(this._sections()[secIndex].cards) } } },
    ];
    form.computeLabel = (schema) => ({
      entity: this._t("ui.panel.lovelace.editor.card.generic.entity"),
      type: t(this._hass, "card_type") })[schema.name];

    const footer = document.createElement("ha-dialog-footer");
    footer.slot = "footer";
    const cancel = document.createElement("ha-button");
    cancel.setAttribute("appearance", "plain");
    cancel.slot = "secondaryAction";
    cancel.textContent = this._t("ui.common.cancel");
    const save = document.createElement("ha-button");
    save.slot = "primaryAction";
    save.textContent = this._t("ui.common.save");
    save.disabled = true;
    footer.append(cancel, save);

    const clean = (c) => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== ""));
    // Vergleichsbasis: die Karte, wie ihr Editor sie beim Laden ergänzt (Standardwerte zählen nicht als Änderung)
    let baseline = clean(card);
    const updateSave = () => { save.disabled = !full.type || deepEqual(clean(full), baseline); };
    const ce = this._cardConfigEditor(undefined, (config, initial) => {
      if (initial && config.type === card.type) baseline = clean(config);
      full = { ...config };
      data = { entity: full.entity, type: full.type };
      form.data = data;
      updateSave();
    });
    ce.box.classList.add("card-config-dialog");
    form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = ev.detail.value ?? {};
      // Bei Typwechsel passen die Optionen der alten Karte meist nicht: nur Entität und Layout bleiben
      full = v.type === full.type ? { ...full, entity: v.entity }
        : clean({ type: v.type, entity: v.entity, grid_options: full.grid_options });
      data = { entity: v.entity, type: v.type };
      form.data = data;
      updateSave();
      if (full.type) ce.setValue(clean(full));
    });
    cancel.addEventListener("click", () => { dialog.open = false; });
    save.addEventListener("click", () => {
      const secs = this._sections();
      const { type, entity, ...rest } = clean(full);
      secs[secIndex].cards[index] = { type, ...(entity ? { entity } : {}), ...rest };
      this._setSections(secs);
      dialog.open = false;
    });
    for (const type of ["opened", "after-show", "closed"]) {
      dialog.addEventListener(type, (ev) => {
        ev.stopPropagation();
        if (type === "closed" && ev.target === dialog) {
          dialog.remove();
          this._cardEditors?.delete(ce);
        }
      });
    }
    dialog.append(form, ce.box, footer);
    this.shadowRoot.append(dialog);
    dialog.open = true;
    ce.setValue(clean(full));
  }

  _applyHass() {
    this._form.hass   = this._hass;
    this._picker.hass = this._hass;
    this._scAdd.hass  = this._hass;
    this._scCal.hass  = this._hass;
    if (this._areasForm) this._areasForm.hass = this._hass;
    if (this._suggestedForm) this._suggestedForm.hass = this._hass;
    this._syncCardTypes();
    for (const ce of this._cardEditors ?? []) ce.sync();
    for (const p of this._secPanels ?? []) {
      p.form.hass = this._hass;
      p.add.hass = this._hass;
      p.list.querySelectorAll("state-badge").forEach((b) => {
        b.hass = this._hass;
        b.stateObj = this._hass.states[b.dataset.entity];
      });
    }
    this._list.querySelectorAll("state-badge").forEach((b) => {
      b.hass = this._hass;
      b.stateObj = this._hass.states[b.dataset.entity];
    });
  }

  /** Automatische Wahl wie im Original: alphabetisch erste sichtbare weather-Entität ohne Kategorie. */
  _autoWeatherEntity() {
    return Object.keys(this._hass.states)
      .filter((id) => id.startsWith("weather.") &&
        !this._hass.entities?.[id]?.hidden && !this._hass.entities?.[id]?.entity_category)
      .sort()[0];
  }

  /** Anzeigename der Wetter-Entität, die die Übersicht verwendet (konfiguriert oder automatisch). */
  _weatherEntityName(id) {
    return id ? (this._hass.states[id]?.attributes?.friendly_name || id) : "\u2013";
  }

  /**
   * Dialog am Wetter-Eintrag der Zusammenfassungen: Wetter-Entität (leer = automatisch), Karte
   * (Standard = Kachel wie im Original) und darunter der Karteneditor mit Vorschau; gespeichert
   * werden nur Abweichungen von der erzeugten Karte (weather_card_options).
   */
  _editWeather() {
    const cardValue = (v) => (v && v !== "original" ? v : undefined);
    const schema = () => [
      { name: "weather_entity", selector: { entity: { domain: "weather" } } },
      { name: "weather_card", selector: { select: { mode: "dropdown", options: this._weatherCardOptions() } } },
    ];
    this._summarySettingsDialog({
      key: "weather",
      width: "medium",
      schema: schema(),
      data: { weather_entity: this._config.weather_entity, weather_card: this._config.weather_card || "original" },
      extra: { weather_card_options: this._config.weather_card_options },
      computeLabel: (s) => (s.name === "weather_card"
        ? t(this._hass, "card_type")
        : this._t("ui.panel.lovelace.editor.card.generic.entity")),
      computeHelper: (s) => (s.name === "weather_entity"
        ? t(this._hass, "weather_helper", { entity: this._weatherEntityName(this._autoWeatherEntity()) })
        : undefined),
      toPatch: (v) => ({ weather_entity: v.weather_entity || undefined, weather_card: cardValue(v.weather_card) }),
      extend: ({ form, setExtra, getExtra, onClose }) => this._weatherCardSection({ form, schema, cardValue, setExtra, getExtra, onClose }),
    });
  }

  /** Kartenauswahl für die Wetter-Zusammenfassung: Standard (Kachel) + passende eingebaute/installierte Karten. */
  _weatherCardOptions() {
    const cards = (this._weatherCards ?? []).filter((c) => c.type !== "tile");
    const options = this._domainCardOptions("weather", cards);
    const custom = this._config.weather_card;
    if (custom && !options.some((o) => o.value === custom)) options.push({ value: custom, label: custom });
    return options;
  }

  /**
   * Karteneditor im Wetter-Dialog: Basis = weatherCard() für die gewählte (oder automatische)
   * Entität und Karte ohne Grundeinstellungen; Kartenwechsel verwirft die Grundeinstellungen.
   */
  _weatherCardSection({ form, schema, cardValue, setExtra, getExtra, onClose }) {
    const host = document.createElement("div");
    let current = form.data;
    const base = () => {
      const id = current.weather_entity || this._autoWeatherEntity();
      return id ? weatherCard(this._hass, id, { weather_card: cardValue(current.weather_card) }) : undefined;
    };
    // Standardwerte, die der Karteneditor beim Laden selbst ergänzt (z. B. vertical: false),
    // gehören zur Basis und werden nicht als Abweichung gespeichert
    let loaded;
    let loadDefaults = {};
    const ce = this._cardConfigEditor("weather_card_options_hint", (config, initial) => {
      if (initial) {
        loadDefaults = Object.fromEntries(Object.entries(config).filter(([k]) => !(k in (loaded ?? {}))));
        return;
      }
      const b = base();
      if (!b || config.type !== b.type) return;
      const ref = { ...loadDefaults, ...b };
      const changed = Object.fromEntries(Object.entries(config)
        .filter(([k, v]) => !CARD_ENTITY_KEYS.has(k) && !deepEqual(v, ref[k])));
      setExtra({ weather_card_options: Object.keys(changed).length ? { type: b.type, ...changed } : undefined });
    });
    ce.box.classList.add("card-config-dialog");
    host.append(ce.box);
    const render = () => {
      const b = base();
      ce.box.hidden = !b;
      if (!b) return;
      const options = getExtra().weather_card_options;
      loaded = options?.type === b.type ? { ...b, ...options, ...pick(b, CARD_ENTITY_KEYS) } : b;
      loadDefaults = {};
      ce.setValue(loaded);
    };
    // Kartenerkennung ist asynchron: Auswahl nachträglich füllen
    if (!this._weatherCards) {
      (this._detectingWeather ??= detectCardsByDomain(this._hass, ["weather"]).then((res) => {
        this._weatherCards = res.weather ?? [];
      })).then(() => { form.schema = schema(); });
    }
    onClose(() => this._cardEditors?.delete(ce));
    return {
      el: host,
      onOpen: render,
      onData: (data) => {
        const cardChanged = cardValue(data.weather_card) !== cardValue(current.weather_card);
        const entityChanged = data.weather_entity !== current.weather_entity;
        current = data;
        if (cardChanged) setExtra({ weather_card_options: undefined });
        if (cardChanged || entityChanged) render();
      },
    };
  }

  /** Dialog am Wartungs-Eintrag der Zusammenfassungen: Einstellungen der Wartungsseite. */
  _editMaintenance() {
    this._summarySettingsDialog({
      key: "maintenance",
      schema: [{ name: "battery_notes_days", selector: { boolean: {} } }],
      data: { battery_notes_days: this._config.battery_notes_days !== false },
      computeLabel: () => t(this._hass, "battery_notes_days"),
      computeHelper: () => t(this._hass, "battery_notes_days_helper"),
      toPatch: (v) => ({ battery_notes_days: v.battery_notes_days === false ? false : undefined }),
    });
  }

  /**
   * Einstellungsdialog eines Zusammenfassungs-Eintrags (Aufbau wie dialog-edit-shortcut.ts):
   * ha-form mit `schema`/`data`, Speichern erst nach einer Änderung; `toPatch` bildet die
   * Formularwerte auf die Strategie-Optionen ab (Standardwerte → undefined, also nicht gespeichert).
   * Optional `extend(ctx)` → `{ el, onOpen?, onData? }`: Zusatzbereich unter dem Formular (z. B.
   * Karteneditor), der über `ctx.setExtra(patch)` weitere Optionen beiträgt (Startwerte: `extra`).
   */
  _summarySettingsDialog({ key, title, width = "small", schema, data: initial, extra: initialExtra = {},
    computeLabel, computeHelper, toPatch, extend }) {
    const combined = (d, x) => JSON.stringify({ ...toPatch(d), ...x });
    const initialPatch = combined(initial, initialExtra);
    let data = { ...initial };
    let extra = { ...initialExtra };
    const closers = [];

    const dialog = document.createElement("ha-dialog");
    dialog.headerTitle = title ?? summaryLabel(this._hass, key);
    dialog.setAttribute("width", width);
    dialog.style.setProperty("--dialog-content-padding", "var(--ha-space-6, 24px)");

    const form = document.createElement("ha-form");
    form.hass = this._hass;
    form.data = data;
    form.schema = schema;
    form.computeLabel = computeLabel;
    if (computeHelper) form.computeHelper = computeHelper;

    const footer = document.createElement("ha-dialog-footer");
    footer.slot = "footer";
    const cancel = document.createElement("ha-button");
    cancel.setAttribute("appearance", "plain");
    cancel.slot = "secondaryAction";
    cancel.textContent = this._t("ui.common.cancel");
    const save = document.createElement("ha-button");
    save.slot = "primaryAction";
    save.textContent = this._t("ui.common.save");
    save.disabled = true;
    footer.append(cancel, save);
    const updateSave = () => { save.disabled = combined(data, extra) === initialPatch; };

    const ext = extend?.({
      form,
      setExtra: (patch) => { extra = { ...extra, ...patch }; updateSave(); },
      getExtra: () => extra,
      onClose: (fn) => closers.push(fn),
    });

    form.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      data = ev.detail.value;
      form.data = data;
      ext?.onData?.(data);
      updateSave();
    });
    cancel.addEventListener("click", () => { dialog.open = false; });
    save.addEventListener("click", () => {
      this._update({ ...toPatch(data), ...extra });
      this._renderShortcuts();
      dialog.open = false;
    });
    // wie _editShortcut: Dialog-Events nicht zum äußeren Editordialog durchlassen
    for (const type of ["opened", "after-show", "closed"]) {
      dialog.addEventListener(type, (ev) => {
        ev.stopPropagation();
        if (type === "closed" && ev.target === dialog) {
          dialog.remove();
          closers.forEach((fn) => fn());
        }
      });
    }
    dialog.append(form, ...(ext?.el ? [ext.el] : []), footer);
    this.shadowRoot.append(dialog);
    dialog.open = true;
    ext?.onOpen?.();
  }

  /** Bereichs-Einstellungen: Auswahl der Bereichskarte (eingebaut + installierte), Schalter nur für die eingebaute. */
  _renderAreas() {
    if (!this._areasForm) return;
    if (!this._areaCards && !this._detectingAreas) {
      this._detectingAreas = detectAreaCards(this._hass).then((cards) => {
        this._areaCards = cards;
        this._renderAreas();
      });
    }
    const custom = this._config.area_card && this._config.area_card !== "area" ? this._config.area_card : "";
    const options = [
      { value: "area", label: `${this._t("ui.common.default")} (${builtinName(this._hass, "area")})` },
      ...(this._areaCards ?? []).map((c) => ({ value: c.type, label: `${c.name} (${c.type.slice(7)})` })),
    ];
    // eine konfigurierte, (noch) nicht erkannte Karte trotzdem anzeigen
    if (custom && !options.some((o) => o.value === custom)) options.push({ value: custom, label: custom });
    this._areasForm.hass = this._hass;
    this._areasForm.schema = [
      { name: "area_card", selector: { select: { mode: "dropdown", options } } },
      ...(custom ? [] : [
        { name: "area_light_status", selector: { boolean: {} } },
        { name: "area_temperature", selector: { boolean: {} } },
      ]),
    ];
    const climate = summaryLabel(this._hass, "climate");
    const security = summaryLabel(this._hass, "security");
    this._areaPagesForm.hass = this._hass;
    this._areaPagesForm.schema = [{ name: "window_sensors", selector: { select: { mode: "dropdown", options: [
      { value: "both", label: `${this._t("ui.common.default")} (${climate}, ${security})` },
      { value: "climate", label: t(this._hass, "only_section", { section: climate }) },
      { value: "security", label: t(this._hass, "only_section", { section: security }) },
    ] } } }];
    this._areaPagesForm.data = { window_sensors: this._config.window_sensors || "both" };
    this._areasForm.data = {
      area_card: custom || "area",
      area_light_status: this._config.area_light_status !== false,
      area_temperature: this._config.area_temperature !== false,
    };
    this._renderAreaCardEditor();
  }

  /** Beispielbereich für den Karteneditor: bevorzugt einer mit Temperatursensor. */
  _sampleArea() {
    const areas = Object.values(this._hass.areas ?? {});
    return areas.find((a) => a.temperature_entity_id) ?? areas[0];
  }

  /** Bereichskarte, die die Übersicht für den Beispielbereich ohne Grundeinstellungen erzeugt. */
  _areaBaseCard() {
    const area = this._sampleArea();
    if (!area) return undefined;
    // ohne Lichtstatus: eine Karte ohne Varianten/Sichtbarkeit
    return areaCards(this._hass, area, [],
      { ...this._config, area_light_status: false, area_card_options: undefined })[0];
  }

  async _renderAreaCardEditor() {
    if (!this._areasPanel?.expanded) return;
    const base = this._areaBaseCard();
    if (!base) return;
    if (!this._areaCe) {
      this._areaCe = this._cardConfigEditor("area_card_options_hint",
        (config, initial) => { if (!initial) this._setAreaCardOptions(config); });
      this.shadowRoot.querySelector("#area-card-config").append(this._areaCe.box);
    }
    const options = this._config.area_card_options;
    const value = options?.type === base.type ? { ...base, ...options, ...pick(base, AREA_FIXED_KEYS) } : base;
    if (deepEqual(value, this._areaCeValue)) return;
    this._areaCeValue = value;
    await this._areaCe.setValue(value);
  }

  /** Nur Abweichungen von der erzeugten Bereichskarte speichern (ohne Bereich, Tippen-Aktion, Sichtbarkeit). */
  _setAreaCardOptions(config) {
    const base = this._areaBaseCard();
    if (!base || config.type !== base.type) return;
    this._areaCeValue = config;
    const changed = Object.fromEntries(Object.entries(config)
      .filter(([k, v]) => !AREA_FIXED_KEYS.has(k) && !deepEqual(v, base[k])));
    const next = Object.keys(changed).length ? { type: base.type, ...changed } : undefined;
    if (deepEqual(next, this._config.area_card_options)) return;
    this._update({ area_card_options: next });
  }


  _syncWelcome() {
    if (!this._form) return;
    this._form.data = { show_welcome_message: !this._config.hide_welcome_message };
  }

  _syncOtherDevices() {
    if (!this._otherDevicesForm) return;
    this._otherDevicesForm.data = { other_devices: !this._config.hide_other_devices };
  }

  _syncSuggested() {
    if (!this._suggestedForm) return;
    const full = this._favs().reduce((n, id) => n + (computeDomain(id) === "camera" ? 2 : 1), 0) >= 8;
    this._suggestedForm.schema = [{ name: "show_suggested_entities", selector: { boolean: {} }, disabled: full }];
    this._suggestedForm.hass   = this._hass;
    this._suggestedForm.data   = { show_suggested_entities: !this._config.hide_suggested_entities };
  }

  // Wie computeEntityPickerDisplay: primary = Entität, secondary = Bereich ▸ Gerät
  _display(entityId) {
    const st = this._hass.states[entityId];
    if (!st) return { primary: entityId, secondary: "" };
    const part = (type) => {
      try { return this._hass.formatEntityName(st, { type }) || ""; } catch { return ""; }
    };
    const entity = part("entity"), device = part("device"), area = part("area");
    const primary = entity || device || st.attributes.friendly_name || entityId;
    const secondary = [area, entity ? device : ""].filter(Boolean).join(" \u25b8 ");
    return { primary, secondary };
  }

  _renderList() {
    const favs = this._favs();
    this._picker.excludeEntities = favs;
    this._list.textContent = "";
    favs.forEach((entityId, index) => {
      const row = document.createElement("div");
      row.className = "favorite-row";

      const handle = document.createElement("div");
      handle.className = "handle";
      const hIcon = document.createElement("ha-svg-icon");
      hIcon.path = MDI_DRAG;
      handle.append(hIcon);

      const item = document.createElement("ha-settings-row");
      item.className = "favorite-content";
      item.setAttribute("slim", "");

      const badge = document.createElement("state-badge");
      badge.slot = "prefix";
      badge.dataset.entity = entityId;
      badge.hass = this._hass;
      badge.stateObj = this._hass.states[entityId];

      const { primary, secondary } = this._display(entityId);
      const heading = document.createElement("span");
      heading.slot = "heading";
      heading.textContent = primary;
      item.append(badge, heading);
      if (secondary) {
        const desc = document.createElement("span");
        desc.slot = "description";
        desc.textContent = secondary;
        item.append(desc);
      }

      const del = document.createElement("ha-icon-button");
      del.path = MDI_DELETE;
      del.label = this._t("ui.common.delete");
      del.addEventListener("click", () => {
        const next = [...this._favs()];
        next.splice(index, 1);
        this._setFavs(next);
      });
      item.append(del);

      row.append(handle, item);
      this._list.append(row);
    });
  }
}

if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, DashboardExtendedStrategyEditor);
