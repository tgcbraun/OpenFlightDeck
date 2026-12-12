# OpenFlightDeck

Run a classic flight instrument panel on a second monitor while flying in X-Plane 12. With the Felis 747-200 loaded, you can also operate the overhead and flight engineer stations from the browser.

**v5.1 · Experimental · For flight simulation only**

![Felis 747-200 overhead in demo mode](docs/overhead.png)

## Try the demo

Install [Node.js 22 or newer](https://nodejs.org/), download the repository using **Code → Download ZIP** and extract it. Open a terminal in the extracted folder and run the following command.

```sh
node server.mjs --demo
```

Open [the panel](http://127.0.0.1:8090). On Windows, double-click **Start-Demo.cmd** instead. The demo uses synthetic readings and echoes switch movements. It does not simulate aircraft systems. Stop the bridge with Ctrl+C before starting live mode.

## Connect to X-Plane 12

1. Load a flight with the X-Plane Web API enabled.
2. Run `node server.mjs` or double-click **Start-Live.cmd** on Windows.
3. Open [the panel](http://127.0.0.1:8090) on your second display. Choose **Fullscreen** to hide the browser controls.

To run the panel on another computer on your trusted LAN, start the bridge there with `node server.mjs --xp=http://192.168.1.20:8086`. Replace the example address with the simulator computer’s address. Keep the simulator API off the public internet.

## Panels

- **Instruments** displays flight instruments, selected MCP targets, flaps and navigation information. **Engines** toggles the engine gauges and fuel summary.
- **Overhead** groups ignition, INS, lights, heat and hydraulic switches in a classic 747 layout. Exterior lighting runs along the lower edge.
- **Engineer** covers electrical power, APU, air, hydraulics and fuel. Select **Engine** within this station for start monitoring and commands.

![Flight engineer station in demo mode](docs/engineer.png)

The main instruments use standard X-Plane datarefs. Interactive systems require a detected Felis 747-200 or demo mode. Live controls can change the simulated aircraft, including shutting down an engine. Check cockpit indications after each action. Full live startup validation, INS calibration and variant testing remain in progress.

## Documentation and tests

- [Felis operating guide](Felis_v5.0.md) covers the controls retained in v5.1.
- [Technical guide](docs/technical-guide.md) includes architecture, datarefs, command mappings, test procedures and known limitations.

Run `node --test tests/*.test.mjs` from the repository root. The app and Node tests require no npm packages. Optional aircraft binding checks need local exports from your own installation.

## License

[MIT](LICENSE). OpenFlightDeck is an independent simulator project. The aircraft and X-Plane are distributed separately.
