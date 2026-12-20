# Swiss Army Knife Telemetry
This is a separate Satisfactory Mod Loader C++ module. It does not link against FRM, start a server, expose player identity data, or edit saves. The host samples storage containers and the Dimensional Depot every five seconds and publishes a read-only JSON file under FactoryGame/Saved/SwissArmyKnife. Connecting as a client to somebody else's world does not produce a host snapshot. Current gross production/consumption and machine internals are not exported.

## Build and package (requires the matching SML SDK)
1. Use the matching SML starter project and Unreal toolchain in the [official C++ setup guide](https://docs.ficsit.app/satisfactory-modding/latest/Development/Cpp/setup.html). Copy the SwissArmyKnifeTelemetry directory into the project's Plugins folder. Confirm that the descriptor's SML/game compatibility matches the target version.
2. Build the Development Editor target so Unreal can discover the module, then package the Windows client using Alpakit. Test in a throwaway host world: add/remove storage, verify both totals and stale snapshots, restart/load a different world, and confirm no external network requests or changes to game files other than the telemetry output.
3. From the Electron project root, stage the extracted mod directory with `node scripts/stage-telemetry.js <path>`, then use `npm run build:win`. This copies the Windows plugin and file manifest into the packaged EXE. Do not commit the staged binaries.
4. The companion can place that verified bundle into a detected Steam install that already has SML, without replacing other mods. It cannot provision SML or launch a modded Steam session. A Steam game restart is required before a newly added mod loads. If the package, game, or SML is missing, the app continues in no-mod save mode.

This directory is source only. Do not call a desktop-only build a live telemetry release; the Unreal package and the end-to-end game test are separate steps.
