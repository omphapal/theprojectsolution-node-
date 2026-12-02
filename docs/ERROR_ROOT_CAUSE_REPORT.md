# Error root-cause report

| Reported symptom | Evidence available | Root-cause conclusion | Fix or next diagnostic |
|---|---|---|---|
| `POST /backend/analytics/events` returns 500 | Frontend event shape is documented; no process listens on the configured Spring port in this workspace and no server log/body was supplied | Backend persistence failure is not diagnosable from this frontend repository. Do not call it fixed. | Capture request/response and Spring stack trace; inspect security/CSRF, controller validation, service, JPA mapping, migrations and MySQL constraints. |
| Hydration warning and `fdprocessedid` attributes | `fdprocessedid` appears to be browser-injected markup; no clean-profile comparison is available | Extension mutation is plausible, but an application mismatch is not ruled out. | Search rendered source and compare hard-refresh HTML in a clean browser profile with extensions disabled, then enabled. Do not blanket-suppress. |
| HMR `/_next/hmr` WebSocket failure | Configured Turbopack root is the app directory; no successful WS handshake capture exists | Runtime/network cause is unverified. | Check port owner, duplicate dev servers, browser Network → WS handshake, terminal output, proxies and rewrites. |
| `THREE.Clock` deprecation | Installed `@react-three/fiber` 9.8.2 still uses the deprecated clock internally | Dependency-originated warning; application does not own Fiber's clock lifecycle. A prerelease v10 switch is not a safe drop-in repair. | Reassess when a compatible stable Fiber release supports Three.Timer; verify frame deltas and render output before upgrading. |
| `PCFSoftShadowMap` removed | Scene selected the removed shadow enum | Application configuration used a removed alias. | Scene now uses the supported percentage/PCF shadow option; verify visually in a live browser. |

The production build and TypeScript check establish static validity only. They do not establish backend availability, HMR handshake success, browser hydration correctness or WebGL visual parity.
