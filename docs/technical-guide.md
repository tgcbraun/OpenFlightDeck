# OpenFlightDeck · Technical project handover · v5.1

**12 December 2026 · X-Plane 12 · Felis 747-200 · Simulator prototype**

[Overhead preview](overhead.png) · [Engineer preview](engineer.png) · [Getting started](../README.md)

This guide covers v5.1. All source paths are relative to the repository root. The checksum below identifies the original standalone distribution.

**Archive SHA-256**  
`09b62ab61b718b6c6c1fe0fe352017a5e90461fcb1a202642d4a2271baa48fe3`

**Current status.** v5.1 changes Overhead placement only. The v5.0 bridge, aircraft mappings, commands and switch behavior carry forward. The user confirmed basic Engineer operation in XP12 at v0.4. Offline checks pass for v5.1. A full live cold-and-dark to takeoff preparation run remains open.

**For the next developer.** Start from the release, retain a rollback copy, and compare local edits before changing code. Preserve the normalized aircraft-independent renderer, Felis identity gate, isolated REST discovery and session-specific write validation. Verify functional labels and system effects with the installed aircraft. Ship the complete folder and update this handover when behavior changes.

| Scope | Display fields | Dataref controls | Additional named commands |
|---|---:|---:|---:|
| Engineer including Engine subview | 186 | 88 | 12 |
| Overhead including three INS CDUs | 216 | 151 | 0 |
| Both stations | 402 | 239 | 12 |

The two main-panel autopilot selectors add ten named commands outside these station totals. The 239 controls are included in the 402 fields. Multiple fields can use one array. Appendices A–C list the main inputs, named commands and every station field.

## 1. Launch and navigation

Extract to a fresh folder on the display computer. Use Node.js 22 or later. No npm install, build, plugin or aircraft edit is needed. Stop any previous bridge with Ctrl+C. Load a flight, run `Start-Live.cmd` and open [the local panel](http://127.0.0.1:8090). Press Ctrl+F5 after upgrading. Use `Start-Demo.cmd` for synthetic feedback. Run one instance per port.

```powershell
# Choose one launch method from the extracted OpenFlightDeck folder
node server.mjs --demo
node server.mjs
node server.mjs --xp=http://192.168.1.20:8086 --port=8091
```

The last example uses a simulator on a trusted LAN. Substitute its address and open the display computer’s local panel on port 8091. The browser bridge binds to loopback. If discovery fails, check `http://127.0.0.1:8086/api/capabilities` on the simulator PC and confirm incoming traffic is enabled.

| Control | Result |
|---|---|
| ENGINES | Toggle the main instrument engine rack. |
| OVERHEAD | Open the pilot systems station between ENGINES and ENGINEER. |
| ENGINEER | Open the flight engineer station. Its **Engine** button toggles the four-engine start instruments and commands. |
| Back to instruments | Close the current station. Clicking its active tab also returns to the main panel. |
| CUSTOMIZE, DAY / NIGHT, FULLSCREEN | Adjust visibility and units, switch theme or enter fullscreen. |

Both systems tabs require a matching Felis or demo mode. A missing station can indicate an identity or subscription issue even when main instruments work. The previous working setup used XP12 12.4.4, Firefox and Node 26.14.0 on Windows. The design supports a second monitor and optional VR use. Frame-time impact still needs measurement.

## 2. Source map and boundaries

| Area | Files | Responsibility |
|---|---|---|
| Local bridge | `server.mjs` | Serves an explicit list of static assets, streams the latest snapshot on `GET /events`, routes switch requests, and selects demo or live mode. |
| XP transport | `connector.mjs`, `datarefs.json` | Discovers the API and session IDs, merges incremental WebSocket updates, normalizes the main instruments, and manages connection and aircraft changes. |
| Aircraft-specific instruments | `profiles.mjs` | Detects the active profile and substitutes selected V/S and captain FD signals. Profile-only identity and raw inputs stay inside the bridge. |
| Main flight and engine UI | `public/index.html`, `public/panel.js`, `public/systems.js`, `public/style.css` | Fixed SVG instrument layout, smoothing, engine and flap display, footer calculations, settings, day/night and fullscreen. The HTML also contains the Overhead and Engineer entries and shared station container. |
| Station catalogue | `public/engineer-layout.mjs` | Shared source of field IDs, dataref names, indices, units, writable types, detents, guards and spring returns. Both server and browser import it. |
| Station bridge | `engineer.mjs`, `engineer-http.mjs`, `engineer-demo.mjs` | Aircraft identity gate, raw telemetry, per-session write validation, indexed writes, press/release, HTTP boundary and isolated demo behavior. |
| Station presentation | `public/engineer.js`, `public/engineer.css` | Panel plates, grouping, analog gauges, switch legends, keyboard/pointer interactions, subview and responsive sizing. |
| Diagnostics and tests | `Diagnose-FD.ps1`, `Diagnose-Engineer.mjs`, `tests/` | Read-only observations from the installed aircraft and repeatable transport, display, binding and command regressions. |

The main instruments consume normalized values. A future MSFS 2024 adapter could feed that contract. The shipped adapter and the Engineer switch semantics target XP12. Preserve the separation between simulator-specific mapping, validated actuation and display code. The WinCtrl CDU fuel-prediction project is separate from OpenFlightDeck.

## 3. Transport, identity and state

1. **Discover.** Read `/api/capabilities`, choosing v3, v2, then v1 among supported versions. A capabilities 404 falls back to v1. Read `/api/{version}/datarefs` and resolve names against the current registry. Numeric IDs belong to the simulator session. The connector requires heartbeat, IAS, pitch and roll to stream. Missing optional fields remain unavailable.
2. **Connect.** Use a fresh `node:http` REST request with `agent:false`, `Connection: close` and a four-second timeout. Then open a native WebSocket to `ws://<XP-host>:8086/api/{version}`. On the owner's XP12/Node installation, switching discovery to a pooled `fetch()` before opening the WebSocket produced a handshake failure associated with code 1006. Isolating REST connections restored live operation. Preserve this detail when refactoring.
3. **Subscribe and merge.** Request 1 subscribes the base mappings by ID. XP sends changed values keyed by ID. Merge deltas, including zero, into the current session. Decode XP data strings from base64/UTF-8 and strip NULs. Preserve missing array elements as null in their original positions. Use the simulator heartbeat to distinguish an unchanged instrument from a stalled connection.
4. **Identify.** The instrument profile accepts Felis branding plus a classic 742 identifier, or the registered Felis V/S wheel plus either of those identity signals. The Engineer gate additionally requires a nonempty aircraft path and requires both Felis branding and a classic identifier somewhere in the combined path/author/name. Accepted classic patterns include B742, 747-200 and 747_200. Presence of a writable name in the registry alone never opens the station.
5. **Add the station.** On a match, request 2 subscribes remaining Engineer IDs on the same socket. The raw cache retains shared N2, EGT and fuel flow even if they arrived before aircraft identification. Main flow converts to kg/h. Engineer flow stays in kg/s. A failed Engineer subscription can leave the main stream running. The status-line count covers the base subscription only.
6. **Publish.** The browser's EventSource consumes `{status,detail,values,engineer?,modes?}`. A live station snapshot has `{session,values,writable,actions}`, with Engineer values keyed by catalogue field ID and a list of writable dataref IDs and a separate list of available command actions. Widgets take their indicated position and needle values from incoming telemetry. A missing value shows as unavailable while zero remains a valid reading.
7. **Recover.** The bridge checks every second for five seconds without simulator updates, closes the session and retries after two seconds. The browser also watches for a stale feed. A detected aircraft path change triggers rediscovery. Losing the active Engineer match also invalidates the session. Pending operations belong to the old socket. A same-path reload or a different Felis variant merits its own acceptance test.

The main inventory contains 60 standard inputs, three aircraft identifiers and four Felis profile inputs. The station catalogue covers 245 distinct datarefs, including 238 custom and seven stock names. N2, EGT and fuel flow overlap the main subscription. The two mode selectors additionally use their own readbacks. Runtime availability depends on the loaded aircraft and API version.

### Autopilot selectors introduced in v0.4.2

`public/ap-modes.mjs` defines each selector and its named commands. `public/ap-knobs.js` renders the two controls below the MCP. Select a label directly or use a knob half to step to the adjacent position. The indicated position comes from the selector dataref. Check the aircraft FMA separately for engagement.

| Selector and readback | Detents in order |
|---|---|
| Pitch mode · `B742/AP_panel/AP_pitch_mode_sel` | -1 TURB, 0 OFF, 1 V/S, 2 IAS, 3 MACH |
| Roll mode · `B742/AP_panel/AP_nav_mode_sel` | 0 INS, 1 HDG, 2 VOR/LOC, 3 ILS, 4 LAND |

## 4. Main instruments and normalized behavior

The main SVG is 1200 × 824 logical units with engines hidden and 1770 × 824 with engines visible. The renderer builds static artwork once, then updates pointers and text at about 30 frames/s. Angular interpolation handles wraparound. Selected MCP targets bypass needle smoothing. Flight instruments include IAS/Mach, attitude/FD, primary and standby altitude with independent barometers, radio altitude/DH, dual RMI, HSI and VSI. Use the local VOR/ADF selectors to change the RMI presentation. The radio-altimeter needle hides above 2500 ft. HSI source/flags, DME validity and VOR/ADF identification qualify the displayed navigation information. Custom INS fidelity remains an open comparison.

| Instrument or calculation | Behavior to preserve |
|---|---|
| MCP strip | COURSE 1, IAS/MACH, HEADING, ALTITUDE and selected VERTICAL SPEED, with optional FLAPS. Use NAV1 selected OBS for the course. The analog VSI displays actual vertical speed. Heading/course use three digits, Mach three decimals. Show zero explicitly and dashes for unavailable targets. |
| Felis selected V/S | Stock selected V/S stayed at zero while the Felis wheel moved. `B742/AP_panel/VS_rotary` reports thousands of ft/min. Use symmetric rounding to the nearest 100 ft/min. Captures of +1.677284, +2.013912 and −1.0078552 gave +1700, +2000 and −1000. An identified Felis with missing wheel data displays dashes. |
| Captain FD | Standard aircraft use command angles and visibility. On Felis use index 0 of `FD_on`, `pitch_dir_ratio` and `roll_dir_ratio` with `fdMode='ratio'`. The stock bars were off while Felis indicated on. The renderer maps roll ratio × 40 to x (±65), and negative pitch ratio × 40 to y (±62). Two near-center samples support the source choice. Large displacement, sign, saturation, FD-off and captain/FO independence still need cockpit comparison. |
| Units and arrays | Convert groundspeed m/s to kt by 1.94384449244. Convert engine fuel flow kg/s to kg/h once by 3600. Keep up to four engine elements. Retain the full flap surface arrays. Determine installed engines from the reported engine count. In the Felis capture, 16 engine slots contained four operating engines. |
| Engine panel | Default rows N1, EGT, N2, FF and EPR, with ITT available. EPR displays two decimal places. Shut-down engines remain visible. Missing engine count and zero engines have distinct display states. Scales are generic. Aircraft with more than four engines show the first four, label that flow accordingly and suppress whole-aircraft endurance. |
| Fuel and endurance | Use stock fuel on board in kg and sum all installed displayed engine flows, including genuine zeros. A missing or invalid engine input makes the sum unavailable. Endurance in minutes is `floor(60 × fuelKg / flowKgPerHour)` using unrounded inputs and positive flow. Zero fuel with positive flow displays 00:00. It estimates time to empty at current engine flow, excluding reserves, routing, APU burn and other losses. A Felis custom total stayed at 30000 while the stock fuel reading changed. |
| Flaps | Angle mode reports the largest absolute actual deflection across both reported surface arrays. Percent mode uses the actual flap ratio. Selected lever ratio is separate. A ratio difference greater than 0.025 shows DIFF. The stock DISAGREE indication takes precedence. Captures covered clean flaps. Cockpit-detent calibration requires extended-flap samples. |
| Browser settings | `ofd.systems.v1` stores engine/FD/flap visibility, flap mode, summary visibility, visible metric rows and fuel units (t/h, kg/h or lb/h for flow). Defaults are engines/FD/flaps/summary on, flap angle, tonnes for quantity and t/h for flow. Merge valid saved choices with defaults. Theme is independent under `theme`. |

For a stable historical cross-check, the Felis returned four N2 readings around 94.17%, EGT of 706–715 °C and total engine flow near 11.53 t/h in one airborne capture. Another live screenshot showed 11,116 kg/h at a different instant. These are sample observations for debugging unit conversions, not test constants for every flight.

## 5. Felis station guide

### 5.1 Overhead layout in v5.1

The panel approximates a [classic 747 overhead](https://media.invisioncic.com/c334187/monthly_2019_03/0366804.jpg.19e346c3edc78da979b59e04d7cf9752.jpg) from the pilots’ seats. The lower edge faces the windscreen. The existing controls are arranged for a wide, flat display. Narrow windows reflow the columns and lighting strip.

| Area | Top to bottom or left to right |
|---|---|
| Left | Eight guarded hydraulic controls, upper and lower yaw dampers, anti-skid and body steering, cockpit lighting with an expandable second group. |
| Upper center | Ignition systems 1 and 2 paired by engine, standby ignition between engines 2 and 3, four starter lamps and fuel lever readings. |
| Center | Three INS selectors with ready and battery lamps and precision indices. Expand **INS control displays** and select CDU1, CDU2 or CDU3. |
| Lower center | Emergency lights and guard, seat belt and no-smoking switches and lamps, wipers flanking the guarded start valve. |
| Right | Radio masters, stall warning, flight directors and compass, nacelle and wing anti-ice, probe heaters and window heat. |
| Bottom strip | Storm, background and overhead lighting, four landing lights in outboard L / inboard L / inboard R / outboard R order, left and right turnoff, navigation, beacon, wing, strobe, logo, dome level and indicator lights. |

**Implementation detail.** `buildOverhead()` in `public/engineer.js` chooses the visible locations. The catalogue’s section names still reflect the original groups. Standby ignition belongs to the avionics group but appears between the engine switches. Change physical placement in the view and `public/engineer.css`. Preserve the IDs, guards, indices and release values in `public/engineer-layout.mjs`. Each field must render once.

**INS scope.** Each CDU provides left, right and from/to text, direction indications, data selector, Auto/Man, brightness, digits 0–9, Insert, Remote, Hold, Clear and four indicator lamps. XP text arrives as base64 and is decoded as UTF-8 with NUL removal. Check selector numbers, hemisphere and position entry against the loaded aircraft. Route import, automatic initialization and alternate navigation system emulation remain outside this build.

### 5.2 Engineer and engine start

| Panel | Current scope and checks |
|---|---|
| AC power distribution | EXT PWR 1 and 2 are visible next to Split. Arrange GPU attachment in the aircraft tablet. GPU service is a raw indication. Compare AC CONN, switch position, ON BUS and bus voltage independently. Expand for ties, fields, generator readings and galleys. |
| APU and DC | APU master, bleed, RPM, EGT, status lamps, main/APU meters, guarded battery, standby, ESS AC selector and ESS bus-off lamp. Expand DC isolation for buses 2–4. |
| Bleed air and packs | Three pack valves, two isolation valves, four engine bleeds and manifold pressure. Expand for cabin readings, pressure mode, rate, altitude, barometer, cabin setting, pack controllers, trim air, gasper and recirculation. Rotary numbers are raw positions. |
| Hydraulics | Four pressure and air pump groups plus guarded electric pump 4. Expand for engine pumps, limiters, reservoir and pressure indications and guarded brake source. |
| Fuel | Tank quantities, ten boost pumps and pressure lamps, crossfeeds, reserve valves and scavenge. Verify tank identity using the indexing table below. |
| Engine | Each column shows N2, EGT, fuel flow, oil pressure and start valve status. Starter 1 and Starter 2 invoke separate Felis commands. Fuel lever toggle requires confirmation and can shut down a running simulated engine. |

Use the installed Felis checklist for simulator operation. The panel supports power establishment, navigation setup, cabin and lighting checks, bleed and fuel configuration, starts, power transfer and taxi preparation. GPU attachment, complete warning tests, flight plan and performance preparation, trim, flap selection, takeoff mode and final readiness remain cockpit tasks. There is no automatic takeoff configuration.

### Hardware semantics that matter for future changes

| Family | Verified implementation detail |
|---|---|
| APU master | `B742/APU/APU_start_sw` uses STOP 0, ON 1 and momentary START 2 with release to ON 1. From STOP, select ON first. Monitor independent APU feedback after an accepted write. |
| Generator and source switches | The installed manipulator bindings distinguish latching directional switches from spring-return switches. APU GEN 1 close and EXT 1 have the directional placard Close / Off / Grd serv (+1 / 0 / −1). APU GEN 2 close and eligible breakers spring to rest. A common-looking face does not imply a common actuator. |
| DC and hydraulic guards | A battery write requires `B742/ELEC/battery_cap` open. Electric pump 4 requires `B742/HYD/elec_pump_sys4_cap` open. Standby uses +1 Normal, 0 Off, −1 Manual on. Hydraulic air pump selectors use +1 Auto, 0 Off, −1 Continuous. |
| Air selectors | `pack_valves_rotary[0..2]` takes float detents 0 Closed, 0.5 Half, 1 Open. Preserve the half position through event handling, validation and transmission. Isolation and engine bleed selectors are separate binary actuators. |
| Fuel indexing | Boost switches and their pressure lamps share slot order: 0/1 main 1 FWD/AFT, 2/3 main 2, 4/5 center L/R, 6/7 main 3, 8/9 main 4. Crossfeed slots 0–3 serve engines 1–4, then 4/5 serve reserves 1/4. Native fuel quantity slots are 0 center, 1–4 mains, 5/6 reserves. The visual tank order differs from array order. |
| Feedback versus input | Cockpit manipulator datarefs drive control travel. Separate `B742/INT_elec/`, `INT_air/`, `INT_hyd/` and `FE_lamps/` signals report results. Keep both when a breaker, valve or pump can be commanded without its system operating. Leave needle-angle channels in degrees unless independently calibrated as an engineering unit. |

## 6. Control requests and feedback

The browser submits a symbolic catalogue ID, requested detent, observed previous detent and current session token. This example operates the main 4 forward pump when its observed position is off.

```json
{"session":"<current token from /events>","id":"pump8","value":1,"expected":0}
```

1. `POST /engineer/set` and `POST /ap/set` accept local panel origins only. The Host must be `127.0.0.1:<port>` or `localhost:<port>` and the HTTP Origin must match exactly. It accepts JSON up to 1024 bytes with exactly the four keys shown. The browser never supplies a raw XP ID, dataref name or array index.
2. Live dataref writes require an active matching aircraft, current token, stream update within 4.5 seconds, an allowlisted control, an observed valid position, a valid requested detent, matching XP type and `is_writable === true`. Guarded switches require the guard's reported open state. The freshness check applies to the update stream as a whole. Each channel need not change every 4.5 seconds.
3. Only one switch operation can be pending per session. `expected` must still equal the observed value. A cockpit movement between click and dispatch can reject the request. The server derives the bound index and sends `dataref_set_values` with that single `{id,value,index?}`. A full-array write could overwrite a neighbor's setting.
4. Each write waits up to 1800 ms for an XP acknowledgement. A momentary actuation normally holds for about 240 ms after acknowledgement, or 1,500 ms for the overhead ground-start switches, then sends its catalogue release detent. Release is attempted on the same active connection even if the press acknowledgement fails. If the socket is lost, check the physical switch in the simulator. No command is replayed into the next aircraft session.
5. The HTTP result is 204 for an accepted request, 400 for malformed input, 403 for a rejected origin/host, 413 for an oversized body, 415 for an unsupported content type, or 409 for a runtime rejection. The browser displays the result and waits for telemetry to reflect the switch and downstream indications. Demo dispatch is local and echoes control changes without modeling spool-up, pressure buildup or power transfer.

### Command paths

- **Autopilot** uses `POST /ap/set` with `pitchMode` or `rollMode` and a target detent. The connector discovers command IDs on API v2/v3. The server checks availability, current position, session and freshness, then dispatches one named command with duration zero.
- **Engine subview** uses `POST /engineer/set` with `act:` plus a mapped field ID, value 1 and the last observed selector or fuel lever position. The bridge sends `command_set_is_active` for 1.5 seconds for starters or an immediate pulse for fuel toggles. The simulator owns the resulting lever state. No direct writes to the fuel lever animation are needed.
- **Overhead ignition** uses indexed dataref writes. Flight is −1, Off is 0 and Ground is a +1 press returning to 0. Use one start path at a time. The 1.5-second interval is provisional. Confirm latching, valve feedback and N2 before attributing an engine response to the request.
- **Guard arrays** use the guard index belonging to the selected channel. A cover on one hydraulic channel must never enable another. Range controls use bounded steps. An accepted write alone cannot establish electrical power, alignment or engine operation.

## 7. Validation and next live session

| Evidence | Status |
|---|---|
| Released archive | Extracted files compared with the ZIP. SHA-256 recorded above. |
| Node regression suites | 31 passed, zero failed on the documentation pass. Includes navigation, transport, command routing, demo feedback, guards, INS keys and aircraft change. |
| Binding check | 238 custom names and all 239 dataref control mappings checked against the supplied registry and cockpit manipulator extracts. Seven stock refs are outside this checker. Named commands use independent discovery. |
| Layout | Separate WebKit demo checks at 1920 × 720, 1920 × 950 and 3840 × 2030. The default Overhead fit without scrolling. Expanded groups can require scrolling. |
| Live acceptance | Pending for the complete v5.1 flow. Numeric binding checks cannot verify all printed labels, simulated system effects, timing, variant support or VR performance. |

### Reproduce a failure or qualify a change

Run the following from the extracted application. The first command runs all shipped Node suites without optional Python dependencies. The second command requires a directory containing `XP12_Datarefs.json` (registry array), `Felis_FE_bindings.txt` and `OFD-switches.txt`. These development evidence files are unnecessary at runtime.

```powershell
node --test tests/*.test.mjs
node tests/check-installed-bindings.mjs "D:\path\to\Reference"
```

For a live comparison, run the appropriate read-only diagnostic with the Felis loaded. Keep the aircraft state, displayed units, physical control/engine/tank number and time alongside the output. Repeat after changing one thing in the cockpit. For a profile discrepancy, record aircraft path, author and UI name as well as the status-line profile.

```powershell
.\Diagnose-FD.ps1
node Diagnose-Engineer.mjs > FE-snapshot.json
```

For a single uncatalogued candidate, use the discovered API version, resolve the exact name from the current registry and read its value. This example reads the pack array in Windows PowerShell. A returned zero and a missing resource have different meanings.

```powershell
$api = 'http://127.0.0.1:8086/api/v3'
$name = 'B742/AIR_COND/pack_valves_rotary'
$row = (Invoke-RestMethod "$api/datarefs").data | Where-Object name -eq $name
if ($null -eq $row) { throw "Dataref missing: $name" }
$row | Select-Object name, id, value_type, is_writable
(Invoke-RestMethod "$api/datarefs/$($row.id)/value").data
```

Optional development checks are `python tests/mock_integration.py` (Python websockets 16.0, with `TEST_FELIS=1` for the Felis fixture) and `python tests/render_test.py` (Playwright and Chromium, with optional `CHROMIUM_PATH`). The simulator supplies the final evidence for propagation to the physical control, electrical/pneumatic/hydraulic effects, and aircraft switching.

### Live acceptance order

1. Confirm the v5.1 header, pilot and FE tabs, complete bottom strip, readable labels and control hit areas at the actual Windows scale. Test both directions of a reversible light switch and compare its cockpit effect.
2. With the GPU attached in the tablet, compare AC CONN, CLOSE, ON BUS, bus voltages and ESS settings. Record cockpit placards for numeric-only selectors.
3. Compare each INS mode with the aircraft. Test a single CDU key, verify the other units are unchanged and confirm real alignment progress, PI and ready indications.
4. Check the guarded hydraulic channels, probe and window heat positions, signs, pressurization scales and pump limiters. Preserve paired before/after snapshots with the aircraft version.
5. On a planned simulator start, verify ignition return and starter duration, fuel lever direction, valve feedback, N2, EGT and flow. Confirm power transfer separately.
6. Verify aircraft switching, disconnect/reconnect, stale-control rejection, VR transitions and frame times. Repeat on the freighter variant before claiming compatibility.

**Adding a field.** Identify its crew purpose and choose indication or actuation. Record registry metadata and a cockpit comparison at multiple states. For an actuator, also find the installed OBJ manipulator, index, allowed values, guard and return behavior. Add the field to the shared catalogue, place it on the appropriate plate, add a demo value and cover its specific failure mode. Re-run the Node and binding checks. For a cosmetic change, confine edits to the Engineer view and check both resolutions. For a new instrument profile, implement the mapping in the bridge and preserve normalized renderer inputs.

### Release lineage and source evidence

| Release | Relevant design decision |
|---|---|
| v0.1–0.2 | External analog flight deck, live transport fix and selected MCP readouts. |
| v0.2.1–0.2.2 | Replaced the second MCP course window with selected V/S and added automatic Felis wheel override. |
| v0.3–0.3.2 | Configurable engine/flap panel, fuel/endurance footer, two-decimal EPR and captain Felis FD ratio override. |
| v0.4 | Aircraft-gated Engineer station, validated switch catalogue, same-origin write path, guarded and momentary controls. |
| v0.4.1 | Engineer-only layout and interaction redesign, viewport scaling, cockpit-style controls/readouts, dedicated Engine subview. Main flight/engine renderer, station catalogue and backend carry forward. |
| v0.4.2 | Added Felis pitch and roll selector commands and independent readback. |
| v5.0 | Added Overhead, expanded Engineer, exposed external power, added INS controls and start commands. |
| v5.1 | Repositioned Overhead controls. No dataref, command or bridge changes. |

The supplied v0.3.2 handover documents earlier instrument development. The v0.4 Engineer guide and v0.4.1 handover document the initial station. The v5.1 ZIP retains `Felis_v5.0.md` for operating scope. Use this edition for current positions. The 298-line `OFD-switches.txt` supplements the previous FE extract. Keep these records with the simulator’s `Felis_FE_commands.txt` and dataref exports for future comparisons.

## Appendix A. Main instrument and profile inventory

The 60 base names come from `datarefs.json`. The last seven are internal profile inputs from `profiles.mjs`. Types were recorded in the supplied XP registry. Units and conversions used by the app are described in §4.

| Normalized/internal key | X-Plane dataref | Export type |
|---|---|---|
| `ias` | `sim/cockpit2/gauges/indicators/airspeed_kts_pilot` | `float` |
| `mach` | `sim/cockpit2/gauges/indicators/mach_pilot` | `float` |
| `pitch` | `sim/cockpit2/gauges/indicators/pitch_AHARS_deg_pilot` | `float` |
| `roll` | `sim/cockpit2/gauges/indicators/roll_AHARS_deg_pilot` | `float` |
| `heading` | `sim/cockpit2/gauges/indicators/heading_AHARS_deg_mag_pilot` | `float` |
| `altitude` | `sim/cockpit2/gauges/indicators/altitude_ft_pilot` | `float` |
| `standbyAltitude` | `sim/cockpit2/gauges/indicators/altitude_ft_stby` | `float` |
| `radioAltitude` | `sim/cockpit2/gauges/indicators/radio_altimeter_height_ft_pilot` | `float` |
| `vsi` | `sim/cockpit2/gauges/indicators/vvi_fpm_pilot` | `float` |
| `groundSpeed` | `sim/flightmodel/position/groundspeed` | `float` |
| `baro` | `sim/cockpit2/gauges/actuators/barometer_setting_in_hg_pilot` | `float` |
| `standbyBaro` | `sim/cockpit2/gauges/actuators/barometer_setting_in_hg_stby` | `float` |
| `dh` | `sim/cockpit2/gauges/actuators/radio_altimeter_bug_ft_pilot` | `float` |
| `maxIas` | `sim/cockpit2/gauges/indicators/max_mach_number_or_speed_kias` | `float` |
| `headingBug` | `sim/cockpit2/autopilot/heading_dial_deg_mag_pilot` | `float` |
| `course` | `sim/cockpit2/radios/actuators/hsi_obs_deg_mag_pilot` | `float` |
| `source` | `sim/cockpit2/radios/actuators/HSI_source_select_pilot` | `int` |
| `hdef` | `sim/cockpit2/radios/indicators/hsi_hdef_dots_pilot` | `float` |
| `vdef` | `sim/cockpit2/radios/indicators/hsi_vdef_dots_pilot` | `float` |
| `hValid` | `sim/cockpit2/radios/indicators/hsi_display_horizontal_pilot` | `int` |
| `vValid` | `sim/cockpit2/radios/indicators/hsi_display_vertical_pilot` | `int` |
| `fromTo` | `sim/cockpit2/radios/indicators/hsi_flag_from_to_pilot` | `int` |
| `fdOn` | `sim/cockpit2/autopilot/flight_director_command_bars_pilot` | `int` |
| `fdPitch` | `sim/cockpit2/autopilot/flight_director_pitch_deg` | `float` |
| `fdRoll` | `sim/cockpit2/autopilot/flight_director_roll_deg` | `float` |
| `hsiDistance` | `sim/cockpit2/radios/indicators/hsi_dme_distance_nm_pilot` | `float` |
| `hsiDmeValid` | `sim/cockpit2/radios/indicators/hsi_has_dme_pilot` | `int` |
| `heartbeat` | `sim/time/total_running_time_sec` | `float` |
| `dme1` | `sim/cockpit2/radios/indicators/nav1_dme_distance_nm` | `float` |
| `dme1Valid` | `sim/cockpit2/radios/indicators/nav1_has_dme` | `int` |
| `nav1Bearing` | `sim/cockpit2/radios/indicators/nav1_bearing_deg_mag` | `float` |
| `nav1Id` | `sim/cockpit2/radios/indicators/nav1_nav_id` | `data` |
| `adf1Bearing` | `sim/cockpit2/radios/indicators/adf1_bearing_deg_mag` | `float` |
| `adf1Id` | `sim/cockpit2/radios/indicators/adf1_nav_id` | `data` |
| `nav1Type` | `sim/cockpit2/radios/indicators/nav1_type` | `int` |
| `dme2` | `sim/cockpit2/radios/indicators/nav2_dme_distance_nm` | `float` |
| `dme2Valid` | `sim/cockpit2/radios/indicators/nav2_has_dme` | `int` |
| `nav2Bearing` | `sim/cockpit2/radios/indicators/nav2_bearing_deg_mag` | `float` |
| `nav2Id` | `sim/cockpit2/radios/indicators/nav2_nav_id` | `data` |
| `adf2Bearing` | `sim/cockpit2/radios/indicators/adf2_bearing_deg_mag` | `float` |
| `adf2Id` | `sim/cockpit2/radios/indicators/adf2_nav_id` | `data` |
| `nav2Type` | `sim/cockpit2/radios/indicators/nav2_type` | `int` |
| `mcpSpeed` | `sim/cockpit2/autopilot/airspeed_dial_kts_mach` | `float` |
| `mcpMachMode` | `sim/cockpit2/autopilot/airspeed_is_mach` | `int` |
| `mcpAltitude` | `sim/cockpit2/autopilot/altitude_dial_ft` | `float` |
| `mcpCourse1` | `sim/cockpit2/radios/actuators/nav1_obs_deg_mag_pilot` | `float` |
| `mcpVerticalSpeed` | `sim/cockpit2/autopilot/vvi_dial_fpm` | `float` |
| `engineCount` | `sim/aircraft/engine/acf_num_engines` | `int` |
| `engineN1` | `sim/cockpit2/engine/indicators/N1_percent` | `float_array` |
| `engineN2` | `sim/cockpit2/engine/indicators/N2_percent` | `float_array` |
| `engineEGT` | `sim/cockpit2/engine/indicators/EGT_deg_C` | `float_array` |
| `engineITT` | `sim/cockpit2/engine/indicators/ITT_deg_C` | `float_array` |
| `engineEPR` | `sim/cockpit2/engine/indicators/EPR_ratio` | `float_array` |
| `engineFF` | `sim/cockpit2/engine/indicators/fuel_flow_kg_sec` | `float_array` |
| `flapSelected` | `sim/cockpit2/controls/flap_handle_request_ratio` | `float` |
| `flapActual` | `sim/cockpit2/controls/flap_system_deploy_ratio` | `float` |
| `flapAngle1` | `sim/flightmodel2/wing/flap1_deg` | `float_array` |
| `flapAngle2` | `sim/flightmodel2/wing/flap2_deg` | `float_array` |
| `flapDisagree` | `sim/cockpit2/controls/flap_disagree` | `int` |
| `fuelOnBoard` | `sim/flightmodel/weight/m_fuel_total` | `float` |
| `aircraftPathId` (internal) | `sim/aircraft/view/acf_relative_path` | `data` |
| `aircraftAuthorId` (internal) | `sim/aircraft/view/acf_author` | `data` |
| `aircraftNameId` (internal) | `sim/aircraft/view/acf_ui_name` | `data` |
| `felisVsWheel` (internal) | `B742/AP_panel/VS_rotary` | `float` |
| `felisFdOn` (internal) | `B742/INT_AP/FD_on` | `int_array` |
| `felisFdPitchRatio` (internal) | `B742/ADI/pitch_dir_ratio` | `float_array` |
| `felisFdRollRatio` (internal) | `B742/ADI/roll_dir_ratio` | `float_array` |

## Appendix B. Named commands

All names below have the prefix `B742/command/`. The bridge resolves session IDs at runtime.

| HTTP request ID | Requested value | Command suffix | Duration |
|---|---|---|---|
| `pitchMode` | -1 · TURB | `AP_pitch_mode_TURB` | Pulse |
| `pitchMode` | 0 · OFF | `AP_pitch_mode_OFF` | Pulse |
| `pitchMode` | 1 · V/S | `AP_pitch_mode_VS` | Pulse |
| `pitchMode` | 2 · IAS | `AP_pitch_mode_IAS` | Pulse |
| `pitchMode` | 3 · MACH | `AP_pitch_mode_MACH` | Pulse |
| `rollMode` | 0 · INS | `AP_nav_select_INS` | Pulse |
| `rollMode` | 1 · HDG | `AP_nav_select_HDG` | Pulse |
| `rollMode` | 2 · VOR/LOC | `AP_nav_select_VOR_LOC` | Pulse |
| `rollMode` | 3 · ILS | `AP_nav_select_ILS` | Pulse |
| `rollMode` | 4 · LAND | `AP_nav_select_LAND` | Pulse |
| `act:ign10` | 1 | `Starter_1_sys_1` | 1.5 s |
| `act:ign11` | 1 | `Starter_2_sys_1` | 1.5 s |
| `act:ign12` | 1 | `Starter_3_sys_1` | 1.5 s |
| `act:ign13` | 1 | `Starter_4_sys_1` | 1.5 s |
| `act:ign20` | 1 | `Starter_1_sys_2` | 1.5 s |
| `act:ign21` | 1 | `Starter_2_sys_2` | 1.5 s |
| `act:ign22` | 1 | `Starter_3_sys_2` | 1.5 s |
| `act:ign23` | 1 | `Starter_4_sys_2` | 1.5 s |
| `act:cut1` | 1 | `Fuel_Cutoff_1` | Pulse |
| `act:cut2` | 1 | `Fuel_Cutoff_2` | Pulse |
| `act:cut3` | 1 | `Fuel_Cutoff_3` | Pulse |
| `act:cut4` | 1 | `Fuel_Cutoff_4` | Pulse |

## Appendix C. Complete station catalogue

Generated from the released JavaScript catalogue. Each row represents one UI field. Brackets give zero-based XP indices. A dash in the control column identifies readback only through the dataref path. See Appendix B for separate command actions. Detent labels describe the UI and remain subject to cockpit confirmation.

### Engine start monitor

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `n21` | N2 1 | `sim/cockpit2/engine/indicators/N2_percent[0]` | — % | — |
| `n22` | N2 2 | `sim/cockpit2/engine/indicators/N2_percent[1]` | — % | — |
| `n23` | N2 3 | `sim/cockpit2/engine/indicators/N2_percent[2]` | — % | — |
| `n24` | N2 4 | `sim/cockpit2/engine/indicators/N2_percent[3]` | — % | — |
| `egt1` | EGT 1 | `sim/cockpit2/engine/indicators/EGT_deg_C[0]` | — °C | — |
| `egt2` | EGT 2 | `sim/cockpit2/engine/indicators/EGT_deg_C[1]` | — °C | — |
| `egt3` | EGT 3 | `sim/cockpit2/engine/indicators/EGT_deg_C[2]` | — °C | — |
| `egt4` | EGT 4 | `sim/cockpit2/engine/indicators/EGT_deg_C[3]` | — °C | — |
| `ff1` | Fuel flow 1 | `sim/cockpit2/engine/indicators/fuel_flow_kg_sec[0]` | — kg/s | — |
| `ff2` | Fuel flow 2 | `sim/cockpit2/engine/indicators/fuel_flow_kg_sec[1]` | — kg/s | — |
| `ff3` | Fuel flow 3 | `sim/cockpit2/engine/indicators/fuel_flow_kg_sec[2]` | — kg/s | — |
| `ff4` | Fuel flow 4 | `sim/cockpit2/engine/indicators/fuel_flow_kg_sec[3]` | — kg/s | — |
| `oil1` | Oil pressure 1 | `sim/cockpit2/engine/indicators/oil_pressure_psi[0]` | — psi | — |
| `oil2` | Oil pressure 2 | `sim/cockpit2/engine/indicators/oil_pressure_psi[1]` | — psi | — |
| `oil3` | Oil pressure 3 | `sim/cockpit2/engine/indicators/oil_pressure_psi[2]` | — psi | — |
| `oil4` | Oil pressure 4 | `sim/cockpit2/engine/indicators/oil_pressure_psi[3]` | — psi | — |
| `startvalve1` | Start valve 1 | `B742/INT_air/start_valve_open[0]` | — state | — |
| `startvalve2` | Start valve 2 | `B742/INT_air/start_valve_open[1]` | — state | — |
| `startvalve3` | Start valve 3 | `B742/INT_air/start_valve_open[2]` | — state | — |
| `startvalve4` | Start valve 4 | `B742/INT_air/start_valve_open[3]` | — state | — |

### APU

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `apuSpeed` | Speed | `sim/cockpit2/electrical/APU_N1_percent` | — % | — |
| `apuEgt` | EGT | `sim/cockpit2/electrical/APU_EGT_c` | — °C | — |
| `apuMaster` | Master selector | `B742/APU/APU_start_sw` | int · 0 Stop, 1 On, 2 Start | 2 → 1 (240 ms) |
| `apuBleed` | Bleed air | `B742/APU/APU_bleed_air_sw` | int · 0 Closed, 1 Open | — |
| `door` | Door | `B742/FE_lamps/APU_door_lit` | — lamp | — |
| `dcPump` | DC pump | `B742/FE_lamps/APU_dc_pump_on_lit` | — lamp | — |
| `fuelLamp` | Fuel valve | `B742/FE_lamps/APU_fuel_valve_lit` | — lamp | — |
| `fault` | Fault | `B742/FE_lamps/APU_fault_lit` | — lamp | — |

### AC distribution

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `apuRelay1` | APU GEN 1 · close switch | `B742/AUX_PWR/APU_GEN1_close_sw` | int · -1 Grd serv, 0 Off, 1 Close | — |
| `apuField1` | APU GEN 1 · trip switch | `B742/AUX_PWR/APU_GEN1_trip_sw` | int · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `apuRelay2` | APU GEN 2 · close switch | `B742/AUX_PWR/APU_GEN2_close_sw` | int · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `apuField2` | APU GEN 2 · trip switch | `B742/AUX_PWR/APU_GEN2_trip_sw` | int · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `genSwitch1` | Generator breaker 1 | `B742/ELEC/bus_gen_close_sw[0]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `genSwitch2` | Generator breaker 2 | `B742/ELEC/bus_gen_close_sw[1]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `genSwitch3` | Generator breaker 3 | `B742/ELEC/bus_gen_close_sw[2]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `genSwitch4` | Generator breaker 4 | `B742/ELEC/bus_gen_close_sw[3]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `splitSwitch` | Split system | `B742/AUX_PWR/APU_split_sys_sw` | int · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `tieSwitch1` | Bus tie switch 1 | `B742/ELEC/bus_tie_close_sw[0]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `tieSwitch2` | Bus tie switch 2 | `B742/ELEC/bus_tie_close_sw[1]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `tieSwitch3` | Bus tie switch 3 | `B742/ELEC/bus_tie_close_sw[2]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `tieSwitch4` | Bus tie switch 4 | `B742/ELEC/bus_tie_close_sw[3]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `fieldSwitch1` | Generator field 1 | `B742/ELEC/field_close_sw[0]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `fieldSwitch2` | Generator field 2 | `B742/ELEC/field_close_sw[1]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `fieldSwitch3` | Generator field 3 | `B742/ELEC/field_close_sw[2]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `fieldSwitch4` | Generator field 4 | `B742/ELEC/field_close_sw[3]` | int_array · -1 Trip, 0 Rest, 1 Close | 1 → 0, -1 → 0 (240 ms) |
| `ext1` | External power 1 | `B742/AUX_PWR/EXT_PWR_1_sw` | int · -1 Grd serv, 0 Off, 1 Close | — |
| `ext2` | External power 2 | `B742/AUX_PWR/EXT_PWR_2_sw` | int · 0 Off, 1 Close | — |
| `galley1` | Galley power 1 | `B742/FE/galley_pwr_sw[0]` | int_array · 0 Off, 1 On | — |
| `galley2` | Galley power 2 | `B742/FE/galley_pwr_sw[1]` | int_array · 0 Off, 1 On | — |
| `galley3` | Galley power 3 | `B742/FE/galley_pwr_sw[2]` | int_array · 0 Off, 1 On | — |
| `galley4` | Galley power 4 | `B742/FE/galley_pwr_sw[3]` | int_array · 0 Off, 1 On | — |
| `genV1` | Gen voltage 1 | `B742/INT_elec/AC_gen_volt[0]` | — V | — |
| `genV2` | Gen voltage 2 | `B742/INT_elec/AC_gen_volt[1]` | — V | — |
| `genV3` | Gen voltage 3 | `B742/INT_elec/AC_gen_volt[2]` | — V | — |
| `genV4` | Gen voltage 4 | `B742/INT_elec/AC_gen_volt[3]` | — V | — |
| `genHz1` | Gen frequency 1 | `B742/INT_elec/AC_gen_freq[0]` | — Hz | — |
| `genHz2` | Gen frequency 2 | `B742/INT_elec/AC_gen_freq[1]` | — Hz | — |
| `genHz3` | Gen frequency 3 | `B742/INT_elec/AC_gen_freq[2]` | — Hz | — |
| `genHz4` | Gen frequency 4 | `B742/INT_elec/AC_gen_freq[3]` | — Hz | — |
| `apuBus1` | APU gen on bus 1 | `B742/INT_elec/APU_gen_on_bus_act[0]` | — state | — |
| `apuBus2` | APU gen on bus 2 | `B742/INT_elec/APU_gen_on_bus_act[1]` | — state | — |
| `gpu1` | External on bus 1 | `B742/INT_elec/AUX_gpu_on_bus_act[0]` | — state | — |
| `gpu2` | External on bus 2 | `B742/INT_elec/AUX_gpu_on_bus_act[1]` | — state | — |
| `gen1` | Engine gen on bus 1 | `B742/INT_elec/eng_gen_on_bus_act[0]` | — state | — |
| `gen2` | Engine gen on bus 2 | `B742/INT_elec/eng_gen_on_bus_act[1]` | — state | — |
| `gen3` | Engine gen on bus 3 | `B742/INT_elec/eng_gen_on_bus_act[2]` | — state | — |
| `gen4` | Engine gen on bus 4 | `B742/INT_elec/eng_gen_on_bus_act[3]` | — state | — |
| `tie1` | Bus tie closed 1 | `B742/INT_elec/eng_gen_bus_tie_act[0]` | — state | — |
| `tie2` | Bus tie closed 2 | `B742/INT_elec/eng_gen_bus_tie_act[1]` | — state | — |
| `tie3` | Bus tie closed 3 | `B742/INT_elec/eng_gen_bus_tie_act[2]` | — state | — |
| `tie4` | Bus tie closed 4 | `B742/INT_elec/eng_gen_bus_tie_act[3]` | — state | — |
| `split` | Split breaker closed | `B742/INT_elec/bus_split_close_act` | — state | — |
| `ac1` | AC bus 1 | `B742/INT_elec/AC_bus_volt_1` | — V | — |
| `ac2` | AC bus 2 | `B742/INT_elec/AC_bus_volt_2` | — V | — |
| `ac3` | AC bus 3 | `B742/INT_elec/AC_bus_volt_3` | — V | — |
| `ac4` | AC bus 4 | `B742/INT_elec/AC_bus_volt_4` | — V | — |
| `connected1` | AC connected 1 | `B742/FE_lamps/AUX_AC_conn_1` | — lamp | — |
| `connected2` | AC connected 2 | `B742/FE_lamps/AUX_AC_conn_2` | — lamp | — |
| `gpuService` | GPU service | `B742/GHD/GPU` | — raw | — |

### DC and battery

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `guard` | Battery guard | `B742/ELEC/battery_cap` | int · 0 Closed, 1 Open | — |
| `battery` | Battery | `B742/ELEC/battery_sw` | int · 0 Off, 1 On | `B742/ELEC/battery_cap` |
| `standby` | Standby power | `B742/ELEC/standby_power_sw` | int · -1 Manual on, 0 Off, 1 Normal | — |
| `ess` | ESS AC selector | `B742/ELEC/ESS_bus_sel` | int · 0 0, 1 1, 2 2, 3 3, 4 4 | — |
| `mainV` | Main battery | `B742/INT_elec/bat_main_volt` | — V | — |
| `mainA` | Main current | `B742/INT_elec/bat_main_amp` | — A | — |
| `apuV` | APU battery | `B742/INT_elec/bat_apu_volt` | — V | — |
| `apuA` | APU current | `B742/INT_elec/bat_apu_amp` | — A | — |
| `essV` | ESS DC bus | `B742/INT_elec/DC_bus_volt_ESS` | — V | — |
| `essOff` | ESS bus off | `B742/FE_lamps/ess_bus_off` | — lamp | — |
| `dcIso2` | DC isolation 2 | `B742/FE/DC_bus_isolation_2_sw` | int · 0 0, 1 1 | — |
| `dcIso3` | DC isolation 3 | `B742/FE/DC_bus_isolation_3_sw` | int · 0 0, 1 1 | — |
| `dcIso4` | DC isolation 4 | `B742/FE/DC_bus_isolation_4_sw` | int · 0 0, 1 1 | — |

### Air and pressurization

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `pack1` | Pack selector 1 | `B742/AIR_COND/pack_valves_rotary[0]` | float_array · 0 Closed, 0.5 Half, 1 Open | — |
| `pack2` | Pack selector 2 | `B742/AIR_COND/pack_valves_rotary[1]` | float_array · 0 Closed, 0.5 Half, 1 Open | — |
| `pack3` | Pack selector 3 | `B742/AIR_COND/pack_valves_rotary[2]` | float_array · 0 Closed, 0.5 Half, 1 Open | — |
| `isol1` | Isolation selector 1 | `B742/AIR_COND/pack_isolation_valves[0]` | int_array · 0 Closed, 1 Open | — |
| `isol2` | Isolation selector 2 | `B742/AIR_COND/pack_isolation_valves[1]` | int_array · 0 Closed, 1 Open | — |
| `ductL` | Duct left | `B742/INT_air/manifol_press[0]` | — raw | — |
| `ductR` | Duct right | `B742/INT_air/manifol_press[1]` | — raw | — |
| `bleed1` | Engine bleed selector 1 | `B742/AIR_COND/bleed_air_valves[0]` | int_array · 0 Closed, 1 Open | — |
| `bleed2` | Engine bleed selector 2 | `B742/AIR_COND/bleed_air_valves[1]` | int_array · 0 Closed, 1 Open | — |
| `bleed3` | Engine bleed selector 3 | `B742/AIR_COND/bleed_air_valves[2]` | int_array · 0 Closed, 1 Open | — |
| `bleed4` | Engine bleed selector 4 | `B742/AIR_COND/bleed_air_valves[3]` | int_array · 0 Closed, 1 Open | — |
| `cabalt` | Cabin altitude | `B742/INT_air/cabin_alt_ft` | — ft | — |
| `cabrate` | Cabin rate | `B742/INT_air/cabin_vvi_fpm` | — ft/min | — |
| `cabdiff` | Differential | `B742/INT_air/cabin_diff_psi` | — psi | — |
| `packCtl1` | Pack control 1 | `B742/AIR_COND/pack_control_sw[0]` | int_array · 0 Off, 1 On | — |
| `packCtl2` | Pack control 2 | `B742/AIR_COND/pack_control_sw[1]` | int_array · 0 Off, 1 On | — |
| `packCtl3` | Pack control 3 | `B742/AIR_COND/pack_control_sw[2]` | int_array · 0 Off, 1 On | — |
| `recirc1` | Recirc 1 | `B742/AIR_COND/recilc_fan_zones_sw[0]` | int_array · 0 Off, 1 On | — |
| `recirc2` | Recirc 2 | `B742/AIR_COND/recilc_fan_zones_sw[1]` | int_array · 0 Off, 1 On | — |
| `recirc3` | Recirc 3 | `B742/AIR_COND/recilc_fan_zones_sw[2]` | int_array · 0 Off, 1 On | — |
| `recirc4` | Recirc 4 | `B742/AIR_COND/recilc_fan_zones_sw[3]` | int_array · 0 Off, 1 On | — |
| `trimAir` | Trim air | `B742/AIR_COND/trim_air_sw` | int · 0 Off, 1 On | — |
| `gasper` | Gasper | `B742/AIR_COND/gasper_on_sw` | int · 0 Off, 1 On | — |
| `pressMode` | Mode | `B742/AIR_COND/mode_sel_rotary` | int · 0 0, 1 1, 2 2, 3 3, 4 4 | — |
| `pressRate` | Rate | `B742/AIR_COND/rate_rotary` | float · 0 to 1 by 0.05 | — |
| `pressAlt` | Altitude | `B742/AIR_COND/altitude_rotary` | float · 0 to 26 by 0.2 | — |
| `pressBaro` | Barometer | `B742/AIR_COND/baro_set_rotary` | float · 0 to 24 by 0.05 | — |
| `pressSet` | Cabin set | `B742/AIR_COND/cabin_alt_press_set` | float · -20 to 30 by 1 | — |

### Hydraulics

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `hydPress1` | System pressure 1 | `B742/INT_hyd/sys_press_act[0]` | — raw | — |
| `hydPress2` | System pressure 2 | `B742/INT_hyd/sys_press_act[1]` | — raw | — |
| `hydPress3` | System pressure 3 | `B742/INT_hyd/sys_press_act[2]` | — raw | — |
| `hydPress4` | System pressure 4 | `B742/INT_hyd/sys_press_act[3]` | — raw | — |
| `hydQty1` | Reservoir quantity 1 | `B742/INT_hyd/tank_qty_act[0]` | — raw | — |
| `hydQty2` | Reservoir quantity 2 | `B742/INT_hyd/tank_qty_act[1]` | — raw | — |
| `hydQty3` | Reservoir quantity 3 | `B742/INT_hyd/tank_qty_act[2]` | — raw | — |
| `hydQty4` | Reservoir quantity 4 | `B742/INT_hyd/tank_qty_act[3]` | — raw | — |
| `hydAdp1` | Air pump selector 1 | `B742/HYD/air_pump_sw[0]` | int_array · -1 Continuous, 0 Off, 1 Auto | — |
| `hydAdp2` | Air pump selector 2 | `B742/HYD/air_pump_sw[1]` | int_array · -1 Continuous, 0 Off, 1 Auto | — |
| `hydAdp3` | Air pump selector 3 | `B742/HYD/air_pump_sw[2]` | int_array · -1 Continuous, 0 Off, 1 Auto | — |
| `hydAdp4` | Air pump selector 4 | `B742/HYD/air_pump_sw[3]` | int_array · -1 Continuous, 0 Off, 1 Auto | — |
| `edpLimit1` | Limiter 1 | `B742/HYD/eng_pump_limiter[0]` | int_array · 0 0, 1 1 | — |
| `edpLimit2` | Limiter 2 | `B742/HYD/eng_pump_limiter[1]` | int_array · 0 0, 1 1 | — |
| `edpLimit3` | Limiter 3 | `B742/HYD/eng_pump_limiter[2]` | int_array · 0 0, 1 1 | — |
| `edpLimit4` | Limiter 4 | `B742/HYD/eng_pump_limiter[3]` | int_array · 0 0, 1 1 | — |
| `hydEdp1` | Engine pump selector 1 | `B742/HYD/eng_pump_sw[0]` | int_array · -1 Down, 0 Center, 1 Up | — |
| `hydEdp2` | Engine pump selector 2 | `B742/HYD/eng_pump_sw[1]` | int_array · -1 Down, 0 Center, 1 Up | — |
| `hydEdp3` | Engine pump selector 3 | `B742/HYD/eng_pump_sw[2]` | int_array · -1 Down, 0 Center, 1 Up | — |
| `hydEdp4` | Engine pump selector 4 | `B742/HYD/eng_pump_sw[3]` | int_array · -1 Down, 0 Center, 1 Up | — |
| `hydLow1` | Low quantity 1 | `B742/FE_lamps/HYD_low_qty[0]` | — lamp | — |
| `hydLow2` | Low quantity 2 | `B742/FE_lamps/HYD_low_qty[1]` | — lamp | — |
| `hydLow3` | Low quantity 3 | `B742/FE_lamps/HYD_low_qty[2]` | — lamp | — |
| `hydLow4` | Low quantity 4 | `B742/FE_lamps/HYD_low_qty[3]` | — lamp | — |
| `hydPressLamp1` | EDP pressure light 1 | `B742/FE_lamps/HYD_eng_pump_press[0]` | — lamp | — |
| `hydPressLamp2` | EDP pressure light 2 | `B742/FE_lamps/HYD_eng_pump_press[1]` | — lamp | — |
| `hydPressLamp3` | EDP pressure light 3 | `B742/FE_lamps/HYD_eng_pump_press[2]` | — lamp | — |
| `hydPressLamp4` | EDP pressure light 4 | `B742/FE_lamps/HYD_eng_pump_press[3]` | — lamp | — |
| `hydGuard` | Pump 4 guard | `B742/HYD/elec_pump_sys4_cap` | int · 0 Closed, 1 Open | — |
| `hyd4` | Electric pump 4 | `B742/HYD/elec_pump_sys4_sw` | int · 0 Off, 1 On | `B742/HYD/elec_pump_sys4_cap` |
| `brakeCap` | Brake guard | `B742/HYD/brake_source_select_cap` | int · 0 Closed, 1 Open | — |
| `brakeSource` | Brake source | `B742/HYD/brake_source_select_sw` | int · 0 0, 1 1 | `B742/HYD/brake_source_select_cap` |

### Fuel

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `pump0` | Pump 1 FWD | `B742/FUEL/fuel_boost_pump_sw[0]` | int_array · 0 Off, 1 On | — |
| `pump1` | Pump 1 AFT | `B742/FUEL/fuel_boost_pump_sw[1]` | int_array · 0 Off, 1 On | — |
| `pump2` | Pump 2 FWD | `B742/FUEL/fuel_boost_pump_sw[2]` | int_array · 0 Off, 1 On | — |
| `pump3` | Pump 2 AFT | `B742/FUEL/fuel_boost_pump_sw[3]` | int_array · 0 Off, 1 On | — |
| `pump4` | Pump CTR L | `B742/FUEL/fuel_boost_pump_sw[4]` | int_array · 0 Off, 1 On | — |
| `pump5` | Pump CTR R | `B742/FUEL/fuel_boost_pump_sw[5]` | int_array · 0 Off, 1 On | — |
| `pump6` | Pump 3 FWD | `B742/FUEL/fuel_boost_pump_sw[6]` | int_array · 0 Off, 1 On | — |
| `pump7` | Pump 3 AFT | `B742/FUEL/fuel_boost_pump_sw[7]` | int_array · 0 Off, 1 On | — |
| `pump8` | Pump 4 FWD | `B742/FUEL/fuel_boost_pump_sw[8]` | int_array · 0 Off, 1 On | — |
| `pump9` | Pump 4 AFT | `B742/FUEL/fuel_boost_pump_sw[9]` | int_array · 0 Off, 1 On | — |
| `valve0` | Crossfeed 1 | `B742/FUEL/fuel_crossfeed_valve_rot[0]` | int_array · 0 Closed, 1 Open | — |
| `valve1` | Crossfeed 2 | `B742/FUEL/fuel_crossfeed_valve_rot[1]` | int_array · 0 Closed, 1 Open | — |
| `valve2` | Crossfeed 3 | `B742/FUEL/fuel_crossfeed_valve_rot[2]` | int_array · 0 Closed, 1 Open | — |
| `valve3` | Crossfeed 4 | `B742/FUEL/fuel_crossfeed_valve_rot[3]` | int_array · 0 Closed, 1 Open | — |
| `valve4` | Reserve 1 | `B742/FUEL/fuel_crossfeed_valve_rot[4]` | int_array · 0 Closed, 1 Open | — |
| `valve5` | Reserve 4 | `B742/FUEL/fuel_crossfeed_valve_rot[5]` | int_array · 0 Closed, 1 Open | — |
| `press0` | PRESS 1 FWD | `B742/FE_lamps/fuel_pump_press_lit[0]` | — lamp | — |
| `press1` | PRESS 1 AFT | `B742/FE_lamps/fuel_pump_press_lit[1]` | — lamp | — |
| `press2` | PRESS 2 FWD | `B742/FE_lamps/fuel_pump_press_lit[2]` | — lamp | — |
| `press3` | PRESS 2 AFT | `B742/FE_lamps/fuel_pump_press_lit[3]` | — lamp | — |
| `press4` | PRESS CTR L | `B742/FE_lamps/fuel_pump_press_lit[4]` | — lamp | — |
| `press5` | PRESS CTR R | `B742/FE_lamps/fuel_pump_press_lit[5]` | — lamp | — |
| `press6` | PRESS 3 FWD | `B742/FE_lamps/fuel_pump_press_lit[6]` | — lamp | — |
| `press7` | PRESS 3 AFT | `B742/FE_lamps/fuel_pump_press_lit[7]` | — lamp | — |
| `press8` | PRESS 4 FWD | `B742/FE_lamps/fuel_pump_press_lit[8]` | — lamp | — |
| `press9` | PRESS 4 AFT | `B742/FE_lamps/fuel_pump_press_lit[9]` | — lamp | — |
| `scavenge` | Scavenge pump | `B742/FUEL/scavenge_pump_sw` | int · 0 Off, 1 On | — |
| `qty0` | Center quantity | `sim/cockpit2/fuel/fuel_quantity[0]` | — kg | — |
| `qty1` | Main 1 quantity | `sim/cockpit2/fuel/fuel_quantity[1]` | — kg | — |
| `qty2` | Main 2 quantity | `sim/cockpit2/fuel/fuel_quantity[2]` | — kg | — |
| `qty3` | Main 3 quantity | `sim/cockpit2/fuel/fuel_quantity[3]` | — kg | — |
| `qty4` | Main 4 quantity | `sim/cockpit2/fuel/fuel_quantity[4]` | — kg | — |
| `qty5` | Reserve 1 quantity | `sim/cockpit2/fuel/fuel_quantity[5]` | — kg | — |
| `qty6` | Reserve 4 quantity | `sim/cockpit2/fuel/fuel_quantity[6]` | — kg | — |

### INS mode and status

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `ins1` | INS 1 | `B742/INS1/ovhd_mode` | int · 0 Off, 1 STBY, 2 Align, 3 Nav, 4 ATT | — |
| `ins2` | INS 2 | `B742/INS2/ovhd_mode` | int · 0 Off, 1 STBY, 2 Align, 3 Nav, 4 ATT | — |
| `ins3` | INS 3 | `B742/INS3/ovhd_mode` | int · 0 Off, 1 STBY, 2 Align, 3 Nav, 4 ATT | — |
| `ready1` | Ready 1 | `B742/INS1/ovhd_ready_lit` | — lamp | — |
| `ready2` | Ready 2 | `B742/INS2/ovhd_ready_lit` | — lamp | — |
| `ready3` | Ready 3 | `B742/INS3/ovhd_ready_lit` | — lamp | — |
| `insBat1` | Battery 1 | `B742/INS1/ovhd_bat_lit` | — lamp | — |
| `insBat2` | Battery 2 | `B742/INS2/ovhd_bat_lit` | — lamp | — |
| `insBat3` | Battery 3 | `B742/INS3/ovhd_bat_lit` | — lamp | — |
| `pi1` | PI 1 | `B742/INT_INS/precission_index[0]` | — number | — |
| `pi2` | PI 2 | `B742/INT_INS/precission_index[1]` | — number | — |
| `pi3` | PI 3 | `B742/INT_INS/precission_index[2]` | — number | — |

### Exterior lighting

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `navLight` | Navigation | `B742/ext_light/NAV_sw` | int · 0 Off, 1 On | — |
| `beacon` | Beacon | `B742/ext_light/beacon_sw` | int · 0 Off, 1 On | — |
| `strobe` | Strobe | `B742/ext_light/strobe_sw` | int · 0 Off, 1 On | — |
| `wingLight` | Wing | `B742/ext_light/wing_sw` | int · 0 Off, 1 On | — |
| `logo` | Logo | `B742/ext_light/logo_sw` | int · 0 Off, 1 On | — |
| `turnL` | Turnoff L | `B742/ext_light/runway_turnoff_L_sw` | int · 0 Off, 1 On | — |
| `turnR` | Turnoff R | `B742/ext_light/runway_turnoff_R_sw` | int · 0 Off, 1 On | — |
| `landOL` | Outbd L | `B742/ext_light/landing_outbd_L_sw` | int · 0 Off, 1 On | — |
| `landIL` | Inbd L | `B742/ext_light/landing_inbd_L_sw` | int · 0 Off, 1 On | — |
| `landIR` | Inbd R | `B742/ext_light/landing_inbd_R_sw` | int · 0 Off, 1 On | — |
| `landOR` | Outbd R | `B742/ext_light/landing_outbd_R_sw` | int · 0 Off, 1 On | — |

### Cockpit lighting

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `dome_on_off` | Dome | `B742/cockpit_light/dome_on_off` | int · 0 Off, 1 On | — |
| `storm_on_off` | Storm | `B742/cockpit_light/storm_on_off` | int · 0 Off, 1 On | — |
| `ind_lights_ovhd` | Indicators | `B742/cockpit_light/ind_lights_ovhd` | int · -1 Up, 0 Center, 1 Down | — |
| `ind_lights_FE` | FE indicators | `B742/cockpit_light/ind_lights_FE` | int · -1 Up, 0 Center, 1 Down | — |
| `dome` | Dome level | `B742/cockpit_light/dome` | float · 0 to 1 by 0.05 | — |
| `ovhd` | Overhead | `B742/cockpit_light/ovhd` | float · 0 to 1 by 0.05 | — |
| `front_panel` | Front | `B742/cockpit_light/front_panel` | float · 0 to 1 by 0.05 | — |
| `main_panel_bkgr` | Background | `B742/cockpit_light/main_panel_bkgr` | float · 0 to 1 by 0.05 | — |
| `front_left_panel` | Captain | `B742/cockpit_light/front_left_panel` | float · 0 to 1 by 0.05 | — |
| `front_right_panel` | F/O | `B742/cockpit_light/front_right_panel` | float · 0 to 1 by 0.05 | — |
| `center_fwd_panel` | Center | `B742/cockpit_light/center_fwd_panel` | float · 0 to 1 by 0.05 | — |
| `control_stand_panel` | Pedestal | `B742/cockpit_light/control_stand_panel` | float · 0 to 1 by 0.05 | — |
| `FE_panel` | Engineer | `B742/cockpit_light/FE_panel` | float · 0 to 1 by 0.05 | — |
| `FE_panel_bkgrd` | FE flood | `B742/cockpit_light/FE_panel_bkgrd` | float · 0 to 1 by 0.05 | — |
| `map_left_panel` | Map L | `B742/cockpit_light/map_left_panel` | float · 0 to 1 by 0.05 | — |
| `map_right_panel` | Map R | `B742/cockpit_light/map_right_panel` | float · 0 to 1 by 0.05 | — |

### Instruments and standby ignition

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `essRadio` | Radio ESS | `B742/OVHD/radio_master_bus_ESS_on` | int · 0 Off, 1 On | — |
| `no2Radio` | Radio 2 | `B742/OVHD/radio_master_bus_NO2_on` | int · 0 Off, 1 On | — |
| `compass` | Compass | `B742/OVHD/compass_dim_on_sw` | int · -1 Left, 0 Center, 1 Right | — |
| `fd0` | FD capt | `B742/AP_panel/flight_dir_on_sw[0]` | int_array · 0 Off, 1 On | — |
| `fd1` | FD F/O | `B742/AP_panel/flight_dir_on_sw[1]` | int_array · 0 Off, 1 On | — |
| `stbyIgn` | Stby ignition | `B742/OVHD/stby_ignition_sel` | int · -1 Down, 0 Center, 1 Up | — |

### Cabin signs and warning

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `belts` | Seat belts | `B742/OVHD/fasten_belts` | int · 0 Off, 1 On | — |
| `smoking` | No smoking | `B742/OVHD/no_smoking_button` | int · 0 Off, 1 On | — |
| `beltLit` | Belts | `B742/ovhd_lamps/fasten_sbelts_but_lit` | — lamp | — |
| `smokeLit` | No smoking | `B742/ovhd_lamps/no_smoking_but_lit` | — lamp | — |
| `emergencyCap` | Guard | `B742/OVHD/emerg_lights_cap` | int · 0 Closed, 1 Open | — |
| `emergency` | Exit lights | `B742/OVHD/emerg_lights_sw` | int · 0 Off, 1 Arm, 2 On | `B742/OVHD/emerg_lights_cap` |
| `unarmed` | Unarmed | `B742/ovhd_lamps/emerg_lights_unarm_lit` | — lamp | — |
| `stall` | Stall warn | `B742/OVHD/stall_warn_sw` | int · -1 Test, 0 Normal, 1 Up | -1 → 0 (240 ms) |

### Probe heat

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `probeL` | Probe L | `B742/OVHD/probe_heater_L` | int · -1 Up, 0 Center, 1 Down | — |
| `probeR` | Probe R | `B742/OVHD/probe_heater_R` | int · -1 Up, 0 Center, 1 Down | — |
| `main_pitotL` | Main L | `B742/ovhd_lamps/main_pitot_L` | — lamp | — |
| `main_pitotR` | Main R | `B742/ovhd_lamps/main_pitot_R` | — lamp | — |
| `aux_pitotL` | Aux L | `B742/ovhd_lamps/aux_pitot_L` | — lamp | — |
| `aux_pitotR` | Aux R | `B742/ovhd_lamps/aux_pitot_R` | — lamp | — |
| `TAT_probeL` | TAT L | `B742/ovhd_lamps/TAT_probe_L` | — lamp | — |
| `TAT_probeR` | TAT R | `B742/ovhd_lamps/TAT_probe_R` | — lamp | — |

### Window heat

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `glass2L` | Window 2L | `B742/OVHD/window_heat_sw_2L` | int · 0 Off, 1 On | — |
| `glass1L` | Window 1L | `B742/OVHD/window_heat_sw_1L` | int · -1 Up, 0 Center, 1 Down | — |
| `glass1R` | Window 1R | `B742/OVHD/window_heat_sw_1R` | int · -1 Up, 0 Center, 1 Down | — |
| `glass2R` | Window 2R | `B742/OVHD/window_heat_sw_2R` | int · 0 Off, 1 On | — |
| `heatL2` | Power L2 | `B742/ovhd_lamps/window_heat_pwr_L2_lit` | — lamp | — |
| `heatL1` | Power L1 | `B742/ovhd_lamps/window_heat_pwr_L1_lit` | — lamp | — |
| `heatR1` | Power R1 | `B742/ovhd_lamps/window_heat_pwr_R1_lit` | — lamp | — |
| `heatR2` | Power R2 | `B742/ovhd_lamps/window_heat_pwr_R2_lit` | — lamp | — |
| `heatLights` | Pwr lights | `B742/OVHD/window_heat_power_lights_button` | int · 0 Off, 1 On | — |
| `heatTest` | Pwr test | `B742/OVHD/window_heat_bower_test_button` | int · 0 Rest, 1 Test | 1 → 0 (240 ms) |
| `heatLimit` | Limiter | `B742/OVHD/window_heat_limiter` | int · 0 Closed, 1 Open | — |

### Anti-ice

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `nacelle0` | Nacelle 1 | `B742/OVHD/nacelle_antiice_sw[0]` | int_array · 0 Off, 1 On | — |
| `nacelle1` | Nacelle 2 | `B742/OVHD/nacelle_antiice_sw[1]` | int_array · 0 Off, 1 On | — |
| `nacelle2` | Nacelle 3 | `B742/OVHD/nacelle_antiice_sw[2]` | int_array · 0 Off, 1 On | — |
| `nacelle3` | Nacelle 4 | `B742/OVHD/nacelle_antiice_sw[3]` | int_array · 0 Off, 1 On | — |
| `wingIce` | Wing | `B742/OVHD/wing_antiice_sw` | int · -1 Test, 0 Off, 1 On | -1 → 0 (240 ms) |
| `wingValveL` | Valve L | `B742/ovhd_lamps/wing_heat_valve_L` | — lamp | — |
| `wingValveR` | Valve R | `B742/ovhd_lamps/wing_heat_valve_R` | — lamp | — |

### Yaw dampers and gear

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `yawupCap` | Guard | `B742/OVHD/YAW_damper_on_off_cap_up` | int · 0 Closed, 1 Open | — |
| `yawup` | Yaw Upper | `B742/OVHD/YAW_damper_on_off_sw_up` | int · 0 Off, 1 On | `B742/OVHD/YAW_damper_on_off_cap_up` |
| `yawdnCap` | Guard | `B742/OVHD/YAW_damper_on_off_cap_dn` | int · 0 Closed, 1 Open | — |
| `yawdn` | Yaw Lower | `B742/OVHD/YAW_damper_on_off_sw_dn` | int · 0 Off, 1 On | `B742/OVHD/YAW_damper_on_off_cap_dn` |
| `skidCap` | Guard | `B742/OVHD/anti_skid_on_off_cap` | int · 0 Closed, 1 Open | — |
| `skid` | Anti-skid | `B742/OVHD/anti_skid_on_off_sw` | int · 0 Off, 1 On | `B742/OVHD/anti_skid_on_off_cap` |
| `steerCap` | Guard | `B742/OVHD/body_gear_steer_cap` | int · 0 Closed, 1 Open | — |
| `steer` | Body steer | `B742/OVHD/body_gear_steer_sw` | int · 0 Off, 1 On | `B742/OVHD/body_gear_steer_cap` |

### Ignition and engine feedback

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `ign10` | SYS 1 · 1 | `B742/OVHD/engine_ignition_sys_1[0]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign11` | SYS 1 · 2 | `B742/OVHD/engine_ignition_sys_1[1]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign12` | SYS 1 · 3 | `B742/OVHD/engine_ignition_sys_1[2]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign13` | SYS 1 · 4 | `B742/OVHD/engine_ignition_sys_1[3]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign20` | SYS 2 · 1 | `B742/OVHD/engine_ignition_sys_2[0]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign21` | SYS 2 · 2 | `B742/OVHD/engine_ignition_sys_2[1]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign22` | SYS 2 · 3 | `B742/OVHD/engine_ignition_sys_2[2]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `ign23` | SYS 2 · 4 | `B742/OVHD/engine_ignition_sys_2[3]` | int_array · -1 Flight, 0 Off, 1 Ground | 1 → 0 (1500 ms) |
| `valveLit0` | Start 1 | `B742/ovhd_lamps/starter_valve_lit[0]` | — lamp | — |
| `valveLit1` | Start 2 | `B742/ovhd_lamps/starter_valve_lit[1]` | — lamp | — |
| `valveLit2` | Start 3 | `B742/ovhd_lamps/starter_valve_lit[2]` | — lamp | — |
| `valveLit3` | Start 4 | `B742/ovhd_lamps/starter_valve_lit[3]` | — lamp | — |
| `cut1` | Fuel 1 | `B742/controls/fuel_cut_off_pos_1` | — raw | — |
| `cut2` | Fuel 2 | `B742/controls/fuel_cut_off_pos_2` | — raw | — |
| `cut3` | Fuel 3 | `B742/controls/fuel_cut_off_pos_3` | — raw | — |
| `cut4` | Fuel 4 | `B742/controls/fuel_cut_off_pos_4` | — raw | — |

### Hydraulic controls, wipers and additional lighting

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `startOverrideCap` | Guard | `B742/OVHD/start_valve_cap` | int · 0 Closed, 1 Open | — |
| `startOverride` | Start valve | `B742/OVHD/start_valve_sw` | int · 0 Off, 1 On | `B742/OVHD/start_valve_cap` |
| `wiperL` | Wiper L | `B742/OVHD/WSHLD_wiper_sel_L` | int · 0 0, 1 1, 2 2 | — |
| `wiperR` | Wiper R | `B742/OVHD/WSHLD_wiper_sel_R` | int · 0 0, 1 1, 2 2 | — |
| `elev_rud0Cap` | Guard 1 | `B742/OVHD/HYD_control_elev_rud_cap[0]` | int_array · 0 Closed, 1 Open | — |
| `elev_rud0` | Elev/rud 1 | `B742/OVHD/HYD_control_elev_rud_sw[0]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_elev_rud_cap[0]` |
| `elev_rud1Cap` | Guard 2 | `B742/OVHD/HYD_control_elev_rud_cap[1]` | int_array · 0 Closed, 1 Open | — |
| `elev_rud1` | Elev/rud 2 | `B742/OVHD/HYD_control_elev_rud_sw[1]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_elev_rud_cap[1]` |
| `elev_rud2Cap` | Guard 3 | `B742/OVHD/HYD_control_elev_rud_cap[2]` | int_array · 0 Closed, 1 Open | — |
| `elev_rud2` | Elev/rud 3 | `B742/OVHD/HYD_control_elev_rud_sw[2]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_elev_rud_cap[2]` |
| `elev_rud3Cap` | Guard 4 | `B742/OVHD/HYD_control_elev_rud_cap[3]` | int_array · 0 Closed, 1 Open | — |
| `elev_rud3` | Elev/rud 4 | `B742/OVHD/HYD_control_elev_rud_sw[3]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_elev_rud_cap[3]` |
| `spoil_ail0Cap` | Guard 1 | `B742/OVHD/HYD_control_spoil_ail_cap[0]` | int_array · 0 Closed, 1 Open | — |
| `spoil_ail0` | Spoil/ail 1 | `B742/OVHD/HYD_control_spoil_ail_sw[0]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_spoil_ail_cap[0]` |
| `spoil_ail1Cap` | Guard 2 | `B742/OVHD/HYD_control_spoil_ail_cap[1]` | int_array · 0 Closed, 1 Open | — |
| `spoil_ail1` | Spoil/ail 2 | `B742/OVHD/HYD_control_spoil_ail_sw[1]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_spoil_ail_cap[1]` |
| `spoil_ail2Cap` | Guard 3 | `B742/OVHD/HYD_control_spoil_ail_cap[2]` | int_array · 0 Closed, 1 Open | — |
| `spoil_ail2` | Spoil/ail 3 | `B742/OVHD/HYD_control_spoil_ail_sw[2]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_spoil_ail_cap[2]` |
| `spoil_ail3Cap` | Guard 4 | `B742/OVHD/HYD_control_spoil_ail_cap[3]` | int_array · 0 Closed, 1 Open | — |
| `spoil_ail3` | Spoil/ail 4 | `B742/OVHD/HYD_control_spoil_ail_sw[3]` | int_array · 0 Off, 1 On | `B742/OVHD/HYD_control_spoil_ail_cap[3]` |
| `FE_panel_map` | FE map | `B742/cockpit_light/FE_panel_map` | float · 0 to 1 by 0.05 | — |
| `FE_crkt_brk_main` | Main CB | `B742/cockpit_light/FE_crkt_brk_main` | float · 0 to 1 by 0.05 | — |
| `FE_crkt_brk_ovhd` | OH CB | `B742/cockpit_light/FE_crkt_brk_ovhd` | float · 0 to 1 by 0.05 | — |
| `obs_panel` | Observer | `B742/cockpit_light/obs_panel` | float · 0 to 1 by 0.05 | — |
| `front_left_big_panel` | Capt flood | `B742/cockpit_light/front_left_big_panel` | float · 0 to 1 by 0.05 | — |
| `front_right_big_panel` | F/O flood | `B742/cockpit_light/front_right_big_panel` | float · 0 to 1 by 0.05 | — |
| `ovhd_noname` | OH aux | `B742/cockpit_light/ovhd_noname` | float · 0 to 1 by 0.05 | — |
| `obs1` | Spot 1 | `B742/cockpit_light/OBS_spot_1` | int · 0 Off, 1 On | — |
| `obs2` | Spot 2 | `B742/cockpit_light/OBS_spot_2` | int · 0 Off, 1 On | — |

### CDU1

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `cdu1left` | left | `B742/INS1/left_text_disp` | — text | — |
| `cdu1right` | right | `B742/INS1/right_text_disp` | — text | — |
| `cdu1from_to` | from to | `B742/INS1/from_to_text_disp` | — text | — |
| `cdu1N` | N | `B742/INS1/disp_N` | — state | — |
| `cdu1S` | S | `B742/INS1/disp_S` | — state | — |
| `cdu1E` | E | `B742/INS1/disp_E` | — state | — |
| `cdu1W` | W | `B742/INS1/disp_W` | — state | — |
| `cdu1mode` | Data selector | `B742/INS1/main_mode` | int · 0 0, 1 1, 2 2, 3 3, 4 4, 5 5, 6 6, 7 7 | — |
| `cdu1auto` | Auto / Man | `B742/INS1/auto_man_mode` | int · 0 0, 1 1 | — |
| `cdu1dim` | Brightness | `B742/INS1/dim_knob` | float · 0 to 1 by 0.05 | — |
| `cdu1keyINSERT` | Insert | `B742/INS1/but_INSERT` | int · 0 Rest, 1 Insert | 1 → 0 (240 ms) |
| `cdu1keyREMOTE` | Remote | `B742/INS1/but_REMOTE` | int · 0 Rest, 1 Remote | 1 → 0 (240 ms) |
| `cdu1keyHOLD` | Hold | `B742/INS1/but_HOLD` | int · 0 Rest, 1 Hold | 1 → 0 (240 ms) |
| `cdu1keyCLEAR` | Clear | `B742/INS1/but_CLEAR` | int · 0 Rest, 1 Clear | 1 → 0 (240 ms) |
| `cdu1key0` | 0 | `B742/INS1/but_num[0]` | int_array · 0 Rest, 1 0 | 1 → 0 (240 ms) |
| `cdu1key1` | 1 | `B742/INS1/but_num[1]` | int_array · 0 Rest, 1 1 | 1 → 0 (240 ms) |
| `cdu1key2` | 2 | `B742/INS1/but_num[2]` | int_array · 0 Rest, 1 2 | 1 → 0 (240 ms) |
| `cdu1key3` | 3 | `B742/INS1/but_num[3]` | int_array · 0 Rest, 1 3 | 1 → 0 (240 ms) |
| `cdu1key4` | 4 | `B742/INS1/but_num[4]` | int_array · 0 Rest, 1 4 | 1 → 0 (240 ms) |
| `cdu1key5` | 5 | `B742/INS1/but_num[5]` | int_array · 0 Rest, 1 5 | 1 → 0 (240 ms) |
| `cdu1key6` | 6 | `B742/INS1/but_num[6]` | int_array · 0 Rest, 1 6 | 1 → 0 (240 ms) |
| `cdu1key7` | 7 | `B742/INS1/but_num[7]` | int_array · 0 Rest, 1 7 | 1 → 0 (240 ms) |
| `cdu1key8` | 8 | `B742/INS1/but_num[8]` | int_array · 0 Rest, 1 8 | 1 → 0 (240 ms) |
| `cdu1key9` | 9 | `B742/INS1/but_num[9]` | int_array · 0 Rest, 1 9 | 1 → 0 (240 ms) |
| `cdu1insert` | insert | `B742/INS1/insert_lit` | — lamp | — |
| `cdu1remote` | remote | `B742/INS1/remote_lit` | — lamp | — |
| `cdu1hold` | hold | `B742/INS1/hold_lit` | — lamp | — |
| `cdu1warn` | warn | `B742/INS1/warn_lit` | — lamp | — |

### CDU2

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `cdu2left` | left | `B742/INS2/left_text_disp` | — text | — |
| `cdu2right` | right | `B742/INS2/right_text_disp` | — text | — |
| `cdu2from_to` | from to | `B742/INS2/from_to_text_disp` | — text | — |
| `cdu2N` | N | `B742/INS2/disp_N` | — state | — |
| `cdu2S` | S | `B742/INS2/disp_S` | — state | — |
| `cdu2E` | E | `B742/INS2/disp_E` | — state | — |
| `cdu2W` | W | `B742/INS2/disp_W` | — state | — |
| `cdu2mode` | Data selector | `B742/INS2/main_mode` | int · 0 0, 1 1, 2 2, 3 3, 4 4, 5 5, 6 6, 7 7 | — |
| `cdu2auto` | Auto / Man | `B742/INS2/auto_man_mode` | int · 0 0, 1 1 | — |
| `cdu2dim` | Brightness | `B742/INS2/dim_knob` | float · 0 to 1 by 0.05 | — |
| `cdu2keyINSERT` | Insert | `B742/INS2/but_INSERT` | int · 0 Rest, 1 Insert | 1 → 0 (240 ms) |
| `cdu2keyREMOTE` | Remote | `B742/INS2/but_REMOTE` | int · 0 Rest, 1 Remote | 1 → 0 (240 ms) |
| `cdu2keyHOLD` | Hold | `B742/INS2/but_HOLD` | int · 0 Rest, 1 Hold | 1 → 0 (240 ms) |
| `cdu2keyCLEAR` | Clear | `B742/INS2/but_CLEAR` | int · 0 Rest, 1 Clear | 1 → 0 (240 ms) |
| `cdu2key0` | 0 | `B742/INS2/but_num[0]` | int_array · 0 Rest, 1 0 | 1 → 0 (240 ms) |
| `cdu2key1` | 1 | `B742/INS2/but_num[1]` | int_array · 0 Rest, 1 1 | 1 → 0 (240 ms) |
| `cdu2key2` | 2 | `B742/INS2/but_num[2]` | int_array · 0 Rest, 1 2 | 1 → 0 (240 ms) |
| `cdu2key3` | 3 | `B742/INS2/but_num[3]` | int_array · 0 Rest, 1 3 | 1 → 0 (240 ms) |
| `cdu2key4` | 4 | `B742/INS2/but_num[4]` | int_array · 0 Rest, 1 4 | 1 → 0 (240 ms) |
| `cdu2key5` | 5 | `B742/INS2/but_num[5]` | int_array · 0 Rest, 1 5 | 1 → 0 (240 ms) |
| `cdu2key6` | 6 | `B742/INS2/but_num[6]` | int_array · 0 Rest, 1 6 | 1 → 0 (240 ms) |
| `cdu2key7` | 7 | `B742/INS2/but_num[7]` | int_array · 0 Rest, 1 7 | 1 → 0 (240 ms) |
| `cdu2key8` | 8 | `B742/INS2/but_num[8]` | int_array · 0 Rest, 1 8 | 1 → 0 (240 ms) |
| `cdu2key9` | 9 | `B742/INS2/but_num[9]` | int_array · 0 Rest, 1 9 | 1 → 0 (240 ms) |
| `cdu2insert` | insert | `B742/INS2/insert_lit` | — lamp | — |
| `cdu2remote` | remote | `B742/INS2/remote_lit` | — lamp | — |
| `cdu2hold` | hold | `B742/INS2/hold_lit` | — lamp | — |
| `cdu2warn` | warn | `B742/INS2/warn_lit` | — lamp | — |

### CDU3

| Field ID | Label | Dataref | Control or reading | Guard or return |
|---|---|---|---|---|
| `cdu3left` | left | `B742/INS3/left_text_disp` | — text | — |
| `cdu3right` | right | `B742/INS3/right_text_disp` | — text | — |
| `cdu3from_to` | from to | `B742/INS3/from_to_text_disp` | — text | — |
| `cdu3N` | N | `B742/INS3/disp_N` | — state | — |
| `cdu3S` | S | `B742/INS3/disp_S` | — state | — |
| `cdu3E` | E | `B742/INS3/disp_E` | — state | — |
| `cdu3W` | W | `B742/INS3/disp_W` | — state | — |
| `cdu3mode` | Data selector | `B742/INS3/main_mode` | int · 0 0, 1 1, 2 2, 3 3, 4 4, 5 5, 6 6, 7 7 | — |
| `cdu3auto` | Auto / Man | `B742/INS3/auto_man_mode` | int · 0 0, 1 1 | — |
| `cdu3dim` | Brightness | `B742/INS3/dim_knob` | float · 0 to 1 by 0.05 | — |
| `cdu3keyINSERT` | Insert | `B742/INS3/but_INSERT` | int · 0 Rest, 1 Insert | 1 → 0 (240 ms) |
| `cdu3keyREMOTE` | Remote | `B742/INS3/but_REMOTE` | int · 0 Rest, 1 Remote | 1 → 0 (240 ms) |
| `cdu3keyHOLD` | Hold | `B742/INS3/but_HOLD` | int · 0 Rest, 1 Hold | 1 → 0 (240 ms) |
| `cdu3keyCLEAR` | Clear | `B742/INS3/but_CLEAR` | int · 0 Rest, 1 Clear | 1 → 0 (240 ms) |
| `cdu3key0` | 0 | `B742/INS3/but_num[0]` | int_array · 0 Rest, 1 0 | 1 → 0 (240 ms) |
| `cdu3key1` | 1 | `B742/INS3/but_num[1]` | int_array · 0 Rest, 1 1 | 1 → 0 (240 ms) |
| `cdu3key2` | 2 | `B742/INS3/but_num[2]` | int_array · 0 Rest, 1 2 | 1 → 0 (240 ms) |
| `cdu3key3` | 3 | `B742/INS3/but_num[3]` | int_array · 0 Rest, 1 3 | 1 → 0 (240 ms) |
| `cdu3key4` | 4 | `B742/INS3/but_num[4]` | int_array · 0 Rest, 1 4 | 1 → 0 (240 ms) |
| `cdu3key5` | 5 | `B742/INS3/but_num[5]` | int_array · 0 Rest, 1 5 | 1 → 0 (240 ms) |
| `cdu3key6` | 6 | `B742/INS3/but_num[6]` | int_array · 0 Rest, 1 6 | 1 → 0 (240 ms) |
| `cdu3key7` | 7 | `B742/INS3/but_num[7]` | int_array · 0 Rest, 1 7 | 1 → 0 (240 ms) |
| `cdu3key8` | 8 | `B742/INS3/but_num[8]` | int_array · 0 Rest, 1 8 | 1 → 0 (240 ms) |
| `cdu3key9` | 9 | `B742/INS3/but_num[9]` | int_array · 0 Rest, 1 9 | 1 → 0 (240 ms) |
| `cdu3insert` | insert | `B742/INS3/insert_lit` | — lamp | — |
| `cdu3remote` | remote | `B742/INS3/remote_lit` | — lamp | — |
| `cdu3hold` | hold | `B742/INS3/hold_lit` | — lamp | — |
| `cdu3warn` | warn | `B742/INS3/warn_lit` | — lamp | — |
