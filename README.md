# Swiss Army Knife — Satisfactory Companion

**Swiss Army Knife 0.3.0** is an unofficial Windows companion for live Satisfactory inventories, Satisfactory Calculator map/planners, and automatic community blueprint installation.

## Quick start on Windows

1. Download the Windows artifact from [the latest successful build](https://github.com/Unborne-Fetus/Swiss-Army-Knife/actions/workflows/build.yml), unzip it, and run the portable EXE. No Node.js or npm setup is required.
2. If Ficsit Remote Monitoring is already running, the dashboard connects automatically. Otherwise click **Show latest local save** to get a saved inventory without installing a mod. The app remembers that choice, and you can select a different file instead.
3. For live production and consumption rates, install [Ficsit Remote Monitoring](https://ficsit.app/mod/FicsitRemoteMonitoring), load your world, and use **Copy start command** to copy `/frm http start` into in-game chat. The app reconnects automatically. Set **Web Server Autostart** in FRM if you want this to happen on future game loads.

Saved inventory is read locally and has no live rates. It can include player and machine inventories, so it is not equivalent to the live storage-only numbers. The app never writes to a save or changes the mod configuration. Blueprint tools still require a target session; the app can find it from your latest save.



## Live-first dashboard

The first page connects automatically to Ficsit Remote Monitoring (FRM) on the local machine, using port 8080 by default. If the game or FRM is not yet running, it retries every 10 seconds. No save selection or uploading is required or displayed on the first page. On disconnect, the UI clearly labels the last inventory values as stale while continuing to reconnect.

Live totals and throughput require the FRM mod to be installed and enabled via Satisfactory Mod Manager. The app cannot create this game telemetry on its own.

### Fixing mismatched main process / "No handler registered for live:poll"

Version 0.2.1 accidentally shipped a **newer frontend with an older Electron main process**. This caused "No handler registered for live:poll", disabled live diagnostics and prevented the ad blocker from ever initializing. Version 0.2.2 restores the missing main handlers, tests the IPC contract, and registers all IPC channels before the dashboard loads. A compatibility fallback can temporarily use the older live:read API while the old process is running.

**Close all running Swiss Army Knife windows and fully stop the previous Electron/npm process before launching the new executable.** Refreshing the page or copying new files into a running app does not update the main process. The dashboard now checks the core version and explicitly displays a restart warning on mismatch.

### Fixing "Reconnecting automatically" / localhost:8080

The FRM HTTP server may be stopped even when the mod is installed. In a loaded Satisfactory world:

1. Install and enable [Ficsit Remote Monitoring](https://ficsit.app/mod/FicsitRemoteMonitoring) with Satisfactory Mod Manager if you have not already.
2. Open in-game chat and enter `/frm http start`. This starts the mod's HTTP API.
3. To make the change persistent, enable the FRM web-server **Autostart** option from the game's mod settings.
4. Press **Check connection again** in Swiss Army Knife, or let it retry automatically.

Swiss Army Knife now reads the local game's FRM configuration when available, tries its configured port alongside common local ports, and distinguishes a stopped service from unexpected API data or a wrong port. It shows recovery steps directly on the dashboard rather than a repeating error toast. This is still a real mod requirement: the app cannot start an HTTP server that is not running inside the game.

Change the port in **Settings** to override auto-detection or return to **Auto-detect port** if the chosen port is wrong.

### Ad and tracker protection

The Settings tab contains ad/tracker filtering for Satisfactory Calculator's embedded map, planners, and blueprint browser. It is on by default and uses [Ghostery's Electron ad-blocking engine](https://github.com/ghostery/adblocker), with **uBlock/EasyList-compatible filtering** and a cached ruleset. You can disable it from Settings if it interferes with a website. If full filter lists cannot be loaded, the app uses a clearly identified small offline fallback ruleset. Settings shows whether protection is active, the rule source, a live blocked-request count, and a retry button. Satisfactory Calculator views wait for filter setup before their initial load.

**The actual uBlock Origin Lite extension is not installed inside the app:** Electron does not support the Chrome `declarativeNetRequest` API that the extension requires. The integrated filtering provides similar network and cosmetic filtering for these embedded pages without misrepresenting itself as uBlock Origin Lite.

Inventory rows have game-generated icons extracted locally from FRM's Icons endpoint, with a fallback initial for missing icons. Columns include name, storage, Dimensional Depot, total, production/min, consumption/min and net/min. Click any column header to sort ascending/descending, and use the search box to filter items.

Satisfactory save headers are still scanned in the background solely to determine the blueprint session folder; factory counts on the dashboard come from live telemetry, not static save snapshots.

## Embedded Satisfactory Calculator tools

- **Map:** https://satisfactory-calculator.com/en/interactive-map
- **Production planner:** https://satisfactory-calculator.com/en/planners/production
- **Power planner:** https://satisfactory-calculator.com/en/planners/power

All three load inside separate sandboxed views in the application. They preserve their website session state when switching tabs, require an internet connection and are not cloned or scraped. If the site blocks embedding, use Open in browser from the relevant tab. Save uploads to Satisfactory Calculator remain a deliberate user action.

## Blueprint catalog and automatic installation

Blueprint Manager embeds the original Satisfactory Calculator community catalog at https://satisfactory-calculator.com/en/blueprints. Search and browse its listings, open a blueprint detail page and click Install this blueprint to download both SBP and configuration files into the automatically detected game session. Manual SBP, SBPCFG and ZIP import is also supported.

Windows blueprint directory:

    %LOCALAPPDATA%\FactoryGame\Saved\SaveGames\blueprints\<SESSION NAME>

Existing SBP files are never overwritten; conflicting filenames receive numbered suffixes. Reload the game save after installing blueprints. Satisfactory Calculator's download formats may change, so manual import remains as a fallback.

## Run and build

Requires Windows and Node.js 20+ to run from source.

1. Clone the repository.
2. Run npm install.
3. Run npm start.
4. Launch Satisfactory with Ficsit Remote Monitoring enabled to see live data. The app connects automatically.

On PowerShell systems that block `npm.ps1`, use `npm.cmd install` and `npm.cmd start` instead. Run `npm.cmd test` for automated checks, or `npm.cmd run build:win` for an unsigned portable Windows EXE. GitHub Actions produces a Windows executable artifact after successful tests and packaging.

## Accuracy and limitations

FRM getWorldInv includes storage buildings but excludes belts, pipes, player pockets and factory machine input inventories. Dimensional Depot items are reported separately by getCloudInv. Current production/consumption come from getProdStats when available or getFactory when supported; unavailable fields show a dash. Net production is not necessarily identical to changes in physical storage.

The application contacts local telemetry at 127.0.0.1 and does not upload local saves to Satisfactory Calculator. Each embedded site remains a third-party website with its own privacy practices, isolated from Node.js. This is an initial build that still needs end-to-end testing with real Satisfactory sessions and the live website.

Satisfactory belongs to Coffee Stain Studios; Satisfactory Calculator and FRM are independent community projects. No endorsement or affiliation is claimed. MIT License; dependencies retain their own licenses.
