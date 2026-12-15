# Implementation details – ha-dashboard-extended

> Back to the [README](README.md)

---

## File structure

| File | Strategy / content |
|------|--------------------|
| `dist/dashboard-extended-strategy.js` | Dashboard `custom:dashboard-extended`, registration (`window.customStrategies`), `getCreateSuggestions`, loads all modules with the same `?v=` version |
| `dist/home-overview-view.js` | View `custom:dashboard-extended-home` – welcome message, favorites, floors with area tiles, summaries on the right / on mobile |
| `dist/home-area-view.js` | View `custom:dashboard-extended-area` – area page (lighting, climate, security, media players, scenes, entities by device, battery badge, automations) |
| `dist/home-other-devices-view.js` | View `custom:dashboard-extended-other-devices` – devices without an area, grouped by device |
| `dist/light-view.js` | View `custom:dashboard-extended-light` – light page |
| `dist/security-view.js` | View `custom:dashboard-extended-security` – security page (floors/areas, favorites, alerts, logbook) |
| `dist/maintenance-view.js` | View `custom:dashboard-extended-maintenance` – maintenance page (battery and problem sensors) |
| `dist/climate-view.js` | View `custom:dashboard-extended-climate` – climate page (temperature/humidity, heaters, covers, windows) |
| `dist/media-players-view.js` | View `custom:dashboard-extended-media-players` – media page |
| `dist/home-shortcuts.js` | Summaries and shortcuts |
| `dist/strategy-helpers.js` | Helper functions, view paths, entity filters, tile card generation |
| `dist/view-columns-conditions.js` | Column/breakpoint constants for the responsive layout |
| `dist/i18n.js` | Texts in DE, EN, FR, ES, IT (own texts via `t()`; HA texts via `localize()`) |
| `dist/collapsible-card.js` | `custom:dashboard-extended-collapsible-card` – collapsible sections |
| `dist/card-types.js` | Detection of matching cards per entity type (editor only) |
| `dist/dashboard-extended-editor.js` | Editor (welcome message, favorites, summaries, card types, custom sections) |
| `tests/strategies.test.mjs` | Tests of the strategies as pure functions |

---

## Architecture

### Lazy loading

Each view strategy is only loaded when its view is opened.  
All modules share the same `?v=` version number (via `URL.searchParams`), so a single resource update reloads all modules.

```
dashboard-extended-strategy.js      ← dashboard strategy (always loaded)
├── home-overview-view.js       ← only when the home view is opened
├── home-area-view.js           ← only when an area page is opened
├── home-other-devices-view.js  ← only when the other devices view is opened
├── light-view.js, security-view.js, ...
└── dashboard-extended-editor.js     ← only when the editor is opened
```

### Data sources

All data comes from `hass.areas`, `hass.devices`, `hass.entities`, `hass.floors`, `hass.states`.  
No `callWS`, no REST API calls. Every strategy declares its `registryDependencies`.

### Paths

Area pages use their `area_id` as path. If it collides with a reserved path (`home`, `light`, `climate`, `security`, `maintenance`, `media-players`, `other-devices`), `area-<area_id>` is used instead (`areaViewPath()` in `strategy-helpers.js`).

---

## Registered custom elements

| Element | Class | File |
|---------|-------|------|
| `ll-strategy-dashboard-dashboard-extended` | `DashboardExtendedStrategy` | `dashboard-extended-strategy.js` |
| `ll-strategy-view-dashboard-extended-home` | `HomeOverviewViewStrategy` | `home-overview-view.js` |
| `ll-strategy-view-dashboard-extended-area` | `HomeAreaViewStrategy` | `home-area-view.js` |
| `ll-strategy-view-dashboard-extended-other-devices` | `HomeOtherDevicesViewStrategy` | `home-other-devices-view.js` |
| `ll-strategy-view-dashboard-extended-light` | `LightViewStrategy` | `light-view.js` |
| `ll-strategy-view-dashboard-extended-security` | `SecurityViewStrategy` | `security-view.js` |
| `ll-strategy-view-dashboard-extended-maintenance` | `MaintenanceViewStrategy` | `maintenance-view.js` |
| `ll-strategy-view-dashboard-extended-climate` | `ClimateViewStrategy` | `climate-view.js` |
| `ll-strategy-view-dashboard-extended-media-players` | `MediaPlayersViewStrategy` | `media-players-view.js` |
| `custom:dashboard-extended-collapsible-card` | `CollapsibleCard` | `collapsible-card.js` |

---

## i18n

All display texts live in `dist/i18n.js` (no texts in the rest of the source code).  
Languages: DE, EN, FR, ES, IT. The language is taken from the HA user profile, fallback: English.

- Own texts: `t(hass, "key")` → entries in `i18n.js`
- Standard HA texts: `localize(hass, "ui.panel.lovelace....")` → `hass.localize()`

---

## Development workflow

1. Edit the files under `dist/`.
2. Copy them to `/config/www/` (or `/config/www/community/ha-dashboard-extended/` for a Marketplace install).
3. Bump the version of the dashboard resource (`?v=<n+1>`), so the browser loads all modules again.
4. Run the tests (see below).

---

## Tests

```sh
npm test   # node --test tests/*.test.mjs  (Node ≥ 20)
```

The tests check the strategies as pure functions without a browser.  
44 tests, no external dependency besides Node.js.
