# OpenFlightDeck v5.0 · Felis 747-200
X-Plane 12 simulation only • 12 December 2026 • PoC based on v0.4.2

## First use

Stop the old bridge. Extract into a fresh folder. With Node.js 22+ and the aircraft loaded, run Start-Live.cmd and open http://127.0.0.1:8090. Hard refresh with Ctrl+F5. Start-Demo.cmd uses synthetic feedback. Run only one bridge on port 8090. Neither launcher modifies the aircraft or requires a binding file.

Choose ENGINES for the instrument engine gauges, OVERHEAD for pilot systems or ENGINEER for the FE station. Click the active station again to return. ENGINEER → Engine opens start instruments and commands. Switches follow aircraft feedback. A dot after a label indicates a locked control. Check its guard, connection, current position and whether the simulator makes it writable. A dash means no reading. A dark lamp is a reading.

## Startup coverage and remaining work

| Simulator task | Where to look | What to verify |
|---|---|---|
| Ground power | Engineer → AC power distribution → EXT PWR 1 and 2, beside Split | Arrange GPU service on the Felis tablet. GPU service is a raw indication. Check AC CONN, select CLOSE and verify ON BUS and AC bus voltage separately. Both switches were hidden in the old expandable source section. Source 1 also has ground service. No automatic source transfers. |
| Electrical supply | Engineer → DC meters & battery, APU, AC power | Battery cover, battery, standby, ESS AC positions 0–4, ESS bus off, DC isolation 2–4, APU, generator breakers, fields, ties, split and galleys. Confirm ESS and isolation labels against the cockpit. |
| Cabin and bleed | Engineer → Bleed air & packs → Pressurization, pack control & ventilation | Check mode, rate, altitude, barometer and cabin setting against the cockpit scales. These sliders show raw rotary positions, not flight levels or pressure units. Pack controllers, trim air, gasper and recirculation are separate from valves. |
| Hydraulics and fuel | Engineer → Hydraulic systems → Engine pumps & indications, Fuel control | Check pump limiters, engine and air pumps, guarded brake source, electric pump 4, tank quantities, pump pressure lamps and crossfeeds. Confirm physical labels and limiter operation before using pump changes. |
| Initial navigation | Overhead → Inertial navigation | Three mode selectors, ready, battery and precision index. Expand INS control displays, then CDU1–3 for readouts, numeric input, Insert, Clear, Hold and Remote. Data selector and Auto/Man display numeric detents. Confirm position format, signs and alignment on the installed INS. No route import, automatic initialization or LTN/FMS emulation. |
| Electrical and flight controls | Overhead → Instruments & radio, Yaw dampers & gear | Radio masters, compass light, FD switches, standby ignition, guarded yaw, anti-skid and body steering. Expand for eight guarded hydraulic switches, start valve and wipers. |
| Visibility and cabin | Overhead → Exterior lights, Cockpit lighting, Signs | Eleven exterior switches including four landing and two turnoff lights. Interior knobs use 0–1 in 0.05 increments. Additional lighting contains FE map, breaker, flood and observer controls. Check sign lamps independently of switch readback. |
| Heat and ice | Overhead → Window heat, Probe heat, Anti-ice | Four windows, limiter, power lamps/test, both probes, pitot and TAT lamps, wing and four nacelles. UP, CENTER and DOWN are physical positions. Verify their function in the cockpit before relying on them. |
| Start | Overhead → Engine ignition & start or Engineer → Engine | Each overhead SYS row runs from engine 1 to 4. Ground is a timed +1 press returning to 0. Flight is −1. The Engine view provides separate named starter commands, valve, N2, EGT, flow and oil. Choose one start control at a time. Both paths use a provisional 1.5 s press. Verify valve latching in XP. Fuel lever commands toggle after confirmation and can stop a running engine. Check the actual lever before and after each request. |
| Taxi and takeoff preparation | Both stations and main panel | Verify generator transfer, bleeds, packs, hydraulics, probe heat, signs, lights and ignition. Use the aircraft checklist for warning tests, actual INS alignment, fuel configuration, trim, flaps, performance settings, takeoff mode, flight controls and final clearance. There is no automatic takeoff configuration or readiness verdict. |

## Validation and support

The 298-line OFD-switches export and previous FE bindings confirm numeric positions, index and push returns. They do not prove every printed legend or aircraft side effect. INS, emergency lights and other functional legends require cockpit comparison. The check covered 238 custom datarefs and 239 dataref controls including 151 in Overhead. Seven stock refs are reused. The twelve additional engine commands depend on the session command registry. A dataref write acknowledgement does not guarantee a completed aircraft action.

Run `node --test tests/*.test.mjs` for offline regression tests. For an optional binding comparison, run `node tests/check-installed-bindings.mjs PATH` where PATH contains XP12_Datarefs.json, Felis_FE_bindings.txt and OFD-switches.txt. The JSON can contain only the Felis registry. The source catalogue is public/engineer-layout.mjs. For a live discrepancy run `node Diagnose-Engineer.mjs > FE-snapshot.json` before and after moving the corresponding cockpit control. The diagnostic only reads data. Check any momentary control in the cockpit after a disconnection. Demo does not model power transfer, engine dynamics or INS alignment.

Scope cross-check used [Felis 747 normal procedures](https://www.scribd.com/document/897139866/Felis-747-Normal-Procedures) and the [X-Plane local Web API](https://developer.x-plane.com/article/x-plane-web-api/). Follow the procedure for your installed simulator aircraft.
