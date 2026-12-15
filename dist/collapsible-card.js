/**
 * Klapp-Karte (Erweiterung): Überschrift mit Pfeil, darunter beliebige Karten, die sich
 * auf- und zuklappen lassen. Der Zustand wird je Gerät im localStorage gemerkt.
 *
 *   type: custom:dashboard-extended-collapsible-card
 *   title: Abfahrten
 *   icon: mdi:bus-clock
 *   collapsed: true             # Anfangszustand, solange auf dem Gerät nichts gemerkt ist
 *   storage_key: section-abfahrten # Schlüssel für den gemerkten Zustand
 *   cards: [ … ]                # grid_options.columns wie in einer Section (12 = eine Spalte)
 *
 * Die Kinder-Karten werden wie in einer Section über hui-card erzeugt (visibility je Karte wirkt);
 * von grid_options gilt nur columns, rows wird nicht ausgewertet.
 */
export const COLLAPSIBLE_CARD_TAG = "dashboard-extended-collapsible-card";
const STORAGE_PREFIX = "ha-dashboard-extended:collapsed:";
const MDI_CHEVRON = "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z";

/**
 * Spaltenzahl des inneren Rasters je Breite – wie eine Section über 1/2/3 Spalten
 * (HA-Spalten sind mindestens 320 px breit, Abstand 8 px; je Spalte 12 Rasterspalten).
 */
export function gridColumns(width) {
  return 12 * Math.min(3, Math.max(1, Math.floor((width + 8) / 328)));
}

/** Breite einer Kinder-Karte im inneren Raster (Standard: eine Spalte). */
export function cardSpan(card, columns) {
  const c = card?.grid_options?.columns;
  const n = c === "full" ? columns : Number.isFinite(c) ? c : 12;
  return Math.max(1, Math.min(n, columns));
}

const storage = () => { try { return globalThis.localStorage; } catch { return undefined; } };

export function readCollapsed(key, fallback) {
  const v = storage()?.getItem(STORAGE_PREFIX + key);
  return v === null || v === undefined ? !!fallback : v === "1";
}

export function writeCollapsed(key, collapsed) {
  try { storage()?.setItem(STORAGE_PREFIX + key, collapsed ? "1" : "0"); } catch { /* voll/gesperrt */ }
}

const V = new URL(import.meta.url).search;
const { t } = await import(new URL(`./i18n.js${V}`, import.meta.url));

/** Zustand je Dashboard getrennt: erstes Pfadsegment (url_path) vor den Schlüssel. */
const dashboardPath = () => globalThis.location?.pathname?.split("/")[1] ?? "";

const Base = globalThis.HTMLElement ?? class {};

export class CollapsibleCard extends Base {
  setConfig(config) {
    if (!Array.isArray(config?.cards)) throw new Error(t(globalThis.document?.querySelector("home-assistant")?.hass, "cards_missing"));
    this._config = config;
    this._key = `${dashboardPath()}:${config.storage_key || config.title || "default"}`;
    this._collapsed = readCollapsed(this._key, config.collapsed);
    this._cards = undefined;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._heading) this._heading.hass = hass;
    this._cards?.forEach((c) => { c.hass = hass; });
    if (!this._cards && this._config) this._buildCards();
  }

  getCardSize() { return this._collapsed ? 1 : 1 + 3 * (this._config?.cards.length ?? 0); }

  getGridOptions() { return { columns: "full", rows: "auto" }; }

  connectedCallback() {
    this._ro ??= new ResizeObserver(() => this._layout());
    if (this._body) this._ro.observe(this._body);
  }

  disconnectedCallback() { this._ro?.disconnect(); }

  _render() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const r = this.shadowRoot;
    r.innerHTML = `
      <style>
        :host { display: block; }
        .header { display: flex; align-items: center; cursor: pointer; user-select: none;
                  border-radius: var(--ha-card-border-radius, 12px); }
        .header:focus-visible { outline: 2px solid var(--primary-color); }
        .header > .heading { flex: 1; min-width: 0; pointer-events: none; }
        .chevron { --mdc-icon-size: 24px; color: var(--secondary-text-color); padding: 0 8px;
                   transition: transform 0.2s ease; }
        :host([collapsed]) .chevron { transform: rotate(-90deg); }
        .body { display: grid; grid-template-columns: repeat(var(--cols, 12), minmax(0, 1fr));
                gap: var(--ha-section-grid-row-gap, 8px) var(--ha-section-grid-column-gap, 8px);
                margin-top: var(--ha-section-grid-row-gap, 8px); }
        :host([collapsed]) .body { display: none; }
        .body > * { min-width: 0; }
        .body > [hidden] { display: none; }
      </style>
      <div class="header" role="button" tabindex="0">
        <div class="heading"></div>
        <ha-svg-icon class="chevron"></ha-svg-icon>
      </div>
      <div class="body"></div>`;
    r.querySelector(".chevron").path = MDI_CHEVRON;
    const header = r.querySelector(".header");
    header.addEventListener("click", () => this._toggle());
    header.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this._toggle(); }
    });
    this._body = r.querySelector(".body");
    this._ro?.observe(this._body);
    this._applyCollapsed();
    this._buildHeading();
    if (this._hass) this._buildCards();
  }

  async _helpers() {
    this._helpersPromise ??= window.loadCardHelpers?.();
    return this._helpersPromise;
  }

  async _buildHeading() {
    const { title, icon } = this._config;
    const helpers = await this._helpers();
    const el = helpers.createCardElement({ type: "heading", heading_style: "title", heading: title, icon });
    if (this._hass) el.hass = this._hass;
    this._heading = el;
    this.shadowRoot.querySelector(".heading").replaceChildren(el);
  }

  async _buildCards() {
    const config = this._config;
    this._cards = [];
    const helpers = await this._helpers();
    if (config !== this._config) return;
    // hui-card (wie in einer Section): wertet visibility je Karte aus; ohne hui-card direkt erzeugen
    const useHuiCard = !!globalThis.customElements?.get("hui-card");
    this._cards = config.cards.map((c) => {
      let el;
      if (useHuiCard) {
        el = document.createElement("hui-card");
        el.config = c;
      } else {
        el = helpers.createCardElement(c);
      }
      el.hass = this._hass;
      el._aoSpanCfg = c;
      return el;
    });
    this._body.replaceChildren(...this._cards);
    this._layout();
  }

  _layout() {
    if (!this._body || !this._cards?.length) return;
    const width = this._body.clientWidth || this.clientWidth;
    if (!width) return;
    const cols = gridColumns(width);
    this._body.style.setProperty("--cols", cols);
    [...this._body.children].forEach((wrap, i) => {
      wrap.style.gridColumn = `span ${cardSpan(this._cards[i]._aoSpanCfg, cols)}`;
    });
  }

  _toggle() {
    this._collapsed = !this._collapsed;
    writeCollapsed(this._key, this._collapsed);
    this._applyCollapsed();
    if (!this._collapsed) requestAnimationFrame(() => this._layout());
  }

  _applyCollapsed() {
    this.toggleAttribute("collapsed", this._collapsed);
    this.shadowRoot?.querySelector(".header")?.setAttribute("aria-expanded", String(!this._collapsed));
  }
}
