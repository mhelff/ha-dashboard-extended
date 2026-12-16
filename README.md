# ha-dashboard-extended

Dashboard strategy `custom:dashboard-extended` for Home Assistant. It generates the same dashboard as the built-in **Overview** (home strategy) and adds the extensions described below. Without configuration it looks like the original; all options of the original (favorites, welcome message, summaries, custom shortcuts, security alerts) work unchanged.

Technical details: [IMPLEMENTATION.md](https://github.com/mhelff/ha-dashboard-extended/blob/main/IMPLEMENTATION.md)

![Overview](https://raw.githubusercontent.com/mhelff/ha-dashboard-extended/main/docs/screenshots/overview.png)

---

## Extensions compared to the standard dashboard

### 1. Custom card types per entity type

The original always uses tile cards. Here you can choose a different card per domain – built-in or installed (e.g. Mushroom, Bubble Card, Better Thermostat). The choice applies to all pages (area, light, climate, security, media).

![Climate page with custom card types](https://raw.githubusercontent.com/mhelff/ha-dashboard-extended/main/docs/screenshots/card-types.png)

*Climate page: heaters as Better Thermostat Mini Card, cooker hood as Mushroom Fan Card – everything else as in the original.*

- The editor only offers cards that fit the entity type.
- **Bubble Card**: variants `#button-switch`, `#button-slider`, `#button-state`, `#media-player`, `#cover`, `#climate`, `#select`.
- **Maxi Media Player / Sonos Card**: one card per area instead of one per player; on the media page one card for all players.
- **Default settings per type** (`card_options`): expand the type in the editor to get the card editor of the selected card. Only differences are saved; entity and area are still set by the strategy.

*Editor: Card types*

```yaml
card_types:
  climate: custom:better-thermostat-mini-climate-card
  fan: custom:mushroom-fan-card
  vacuum: custom:mushroom-vacuum-card
  media_player: custom:mini-media-player
card_options:
  climate:
    type: custom:better-thermostat-mini-climate-card
    show_temperature_control: true
    disable_humidity: true
  media_player:
    type: custom:mini-media-player
    artwork: material
    info: short
```

### 2. Customizable area tiles

In the original, the area tiles are fixed area cards.

![Area tiles with light status](https://raw.githubusercontent.com/mhelff/ha-dashboard-extended/main/docs/screenshots/area-tiles.png)

*Yellow icon: a light is on in the living room, kitchen, garage and bathroom.*

- **Different area card** (`area_card`), e.g. `custom:area-card-plus`, with its own default settings (`area_card_options`).
- **Light status**: the area icon turns yellow while a light is on in the area.
- **Temperature** on the tile can be turned off.

*Editor: Areas*

```yaml
area_card: custom:area-card-plus
area_card_options:
  display_type: picture
area_light_status: false   # no yellow icon (built-in card only)
area_temperature: false    # no temperature (built-in card only)
```

### 3. Custom sections

Any number of additional sections with any cards after the favorites – optionally with heading and icon, collapsible (the state is remembered per device) and can be disabled without deleting them.

*Editor: Custom sections*

```yaml
custom_sections:
  - title: Departures
    icon: mdi:bus-clock
    collapsible: true
    collapsed: false
    enabled: true
    cards:
      - type: custom:content-card-another-mvg
        entity: sensor.fasanerie
```

### 4. Extended window status

![Area page](https://raw.githubusercontent.com/mhelff/ha-dashboard-extended/main/docs/screenshots/area-view.png)

For window and door sensors of the [extended_window_status](https://github.com/mhelff/extended_window_status) integration, the tile shows the extended status (e.g. *Tilted*) in the second line instead of just *Open/Closed* – the same for single- and multi-sash windows. The individual sash sensors are not shown as separate tiles. No configuration needed.

### 5. Window sensors in one place only

In the original, windows appear on the area page under both climate and security. With `window_sensors` they appear in only one of the two sections.

*Editor: Areas*

```yaml
window_sensors: climate   # or: security
```

### 6. Battery Notes on the maintenance page

![Maintenance](https://raw.githubusercontent.com/mhelff/ha-dashboard-extended/main/docs/screenshots/maintenance.png)

For battery sensors of [Battery Notes](https://github.com/andrew-codechimp/HA-Battery-Notes), the time since the last battery replacement is shown after the charge level, e.g. "87 % (129 days)". Requires [Mushroom](https://github.com/piitaya/lovelace-mushroom), otherwise regular tiles are used.

*Editor: Summaries → pencil on the "Maintenance" entry*

```yaml
battery_notes_days: false   # turn off
```

### 7. Selectable weather entity and weather card

The original automatically takes the alphabetically first weather entity and shows it as a tile. Here you can set the entity (empty = as in the original) and the card: a built-in one like the weather forecast or an installed weather card, with preview and card editor. Only what differs from the generated card is saved. A card other than the tile takes the full width on phones.

*Editor: Summaries → pencil on the "Weather" entry* (the second line shows the entity in use)

```yaml
weather_entity: weather.home
weather_card: weather-forecast
weather_card_options:
  type: weather-forecast
  forecast_type: hourly
```

### 8. "Other devices" can be hidden

The tile for devices without an area can be hidden.

*Editor: Show other devices*

```yaml
hide_other_devices: true
```

### 9. Calendars in the summaries

The original summaries only offer the built-in summaries and shortcuts. Here you can also add calendars: the first line shows the name of the calendar, the second line its next event – title, *Today*/*Tomorrow* or the weekday and date, plus the time for events that are not all-day. The icon uses the color set for the calendar (Calendar → edit calendar). Tapping opens the calendar's upcoming events, or the target you set with the pencil (e.g. a waste collection dashboard). Uses [Mushroom](https://github.com/piitaya/lovelace-mushroom) (template card in tile look); without Mushroom a regular tile shows the event title and start.

*Editor: Summaries → Add calendar, pencil on the entry for the target*

```yaml
shortcuts:
  - type: calendar
    entity: calendar.waste_collection
    path: /dashboard-waste   # optional, default: the calendar's events
```

---

## Installation

<!-- ha-marketplace:exclude-start -->
### Marketplace

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=mhelff&repository=ha-dashboard-extended&category=plugin)

Or add `https://github.com/mhelff/ha-dashboard-extended` as a custom repository of type **Dashboard** in **Settings → Marketplace**, then install **Dashboard Extended**. The Marketplace adds the dashboard resource itself; reload the browser afterwards.

### Manual

1. Download `dashboard-extended-strategy.zip` from the [latest release](https://github.com/mhelff/ha-dashboard-extended/releases/latest) and extract it to `/config/www/community/ha-dashboard-extended/`.
2. Add a resource (Settings → Dashboards → Resources): `/local/community/ha-dashboard-extended/dashboard-extended-strategy.js?v=1`, type **JavaScript module**. Increase `v` after every update.
<!-- ha-marketplace:exclude-end -->

### Set up the dashboard

1. Add a dashboard (Settings → Dashboards → Add dashboard) and choose **Overview (extended)** under community dashboards.
2. Change the settings via **Edit** in the dashboard.

Requires Home Assistant 2026.12 or later.
