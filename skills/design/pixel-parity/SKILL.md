---
name: pixel-parity
description: "Build UI from a design, verify fidelity, preserve existing behavior and performance, and implement intended new functionality."
---
# Pixel Parity
Use this skill when implementing or redesigning UI from an existing design.

## Completion Standard
A task is complete only when:
```text
IMPLEMENTATION: BUILT
DESIGN:         CONFORM
BEHAVIOR:       CONFORM
```
A design is a target state, not merely a picture.

## 1. Understand the Target
Before coding:
- identify every designed screen, state, panel, modal, and interaction,
- map them to existing implementation where applicable,
- identify existing behavior that must survive,
- identify newly designed functionality,
- mark future scope or exclusions explicitly.
Never silently ignore a designed element.

## 2. Reuse the Design System
Prefer existing components, tokens, primitives, and patterns when they match.
Create something new only when no suitable component exists, the design introduces a genuinely new pattern, or the current component cannot support the required behavior cleanly.
Do not duplicate an existing design-system component just to reproduce a mockup.

## 3. Build the Required UI
Implementation verdicts:
- `BUILT`
- `PARTIAL`
- `LEGACY`
- `MISSING`
- `OUT_OF_SCOPE`
A route, wrapper, or large HTML file does not by itself mean the screen is built.

## 4. Compare Rendered Output
Compare rendered design against rendered implementation, not only source code.
Keep equivalent:
- browser
- viewport
- device scale
- fonts
- locale
- fixture data
- feature flags
- session state
Disable animations during measurement and activate lazy tabs/modals before capture.

## 5. Map Important Elements
Prefer stable semantic identifiers:
```html
<div data-design-id="contract-summary">
```
Use them for meaningful titles, cards, tables, forms, filters, totals, sidebars, and action bars.
Avoid relying only on element order.

## 6. Verify Structure
Check whether required components and structural elements exist.
Structural coverage answers whether the intended UI is present. It does not prove visual fidelity.

## 7. Verify Geometry
For matched elements use:
```js
element.getBoundingClientRect()
```
Compare position, width/height, spacing, alignment, ordering, and responsive layout.
Suggested starting tolerances:
- position delta `<= 8px`
- width delta `<= 4%`
- height delta `<= 5%`
Adjust to project needs.

## 8. Verify Styles
Use:
```js
getComputedStyle(element)
```
Compare a curated visible subset:
- flex/grid properties
- gaps and padding
- typography
- colors
- borders
- radius
- shadows
- opacity
Normalize equivalent values before comparing.

## 9. Verify Visual Output
Capture design and implementation screenshots under identical conditions.
Use pixel diff as a final integration check, not the only diagnostic.
Report root causes such as incorrect spacing, size, alignment, typography, clipping, wrapping, or missing elements.
Design verdicts:
- `CONFORM`
- `MINOR_DEVIATION`
- `DEVIATES`
- `UNMEASURABLE`

## 10. Preserve Existing Behavior
If redesigning existing UI, preserve all required behavior unless the specification explicitly changes it.
Verify relevant:
- buttons and links
- forms and validation
- tabs, filters, sorting, pagination
- modals and dropdowns
- loading, empty, error, and disabled states
- keyboard/focus behavior
- data fetching and mutations
- callbacks, routes, and API contracts
A redesign that looks correct but breaks existing behavior is incomplete.

## 11. Implement New Designed Features
A design may show functionality that does not exist yet.
For each new functional element determine whether it is:
- intended real functionality,
- intentionally non-functional,
- future scope,
- ambiguous
If intended to be real, implement it end-to-end where required:
- UI
- interaction/state
- logic
- persistence/API behavior
- loading
- validation
- errors
- success states
Do not leave dead buttons or fake controls and report completion.
If it is future or intentionally non-functional, mark that explicitly.

## 12. Preserve Performance
A redesign must not materially degrade the experience it replaces.
Check relevant:
- load/render time
- interaction latency
- unnecessary requests
- repeated fetching
- excessive re-renders
- layout shifts
- large DOM growth
- expensive effects
- avoidable asset/bundle growth
Use project thresholds or the previous component as the baseline.
Performance regressions count as behavioral regressions.
Behavior verdicts:
- `CONFORM`
- `DEVIATES`
- `UNMEASURABLE`

## 13. Deterministic Test State
Use the same fixture data when dynamic content affects layout or behavior.
Possible methods:
- request interception
- mock API
- seeded test database
- query parameter
- dedicated test session
Do not confuse different data with different design.

## 14. Failure Semantics
Measurement failure is not design failure.
If the browser, page, fixture, panel load, or viewport measurement fails, report `UNMEASURABLE`.
Recommended exit codes:
- `0` — built, visually conformant, behaviorally conformant
- `1` — measurement succeeded but checks failed
- `2` — measurement itself failed

## 15. Reporting
Keep all dimensions separate:
```text
SCREEN: Contract Details
IMPLEMENTATION: BUILT
DESIGN:         CONFORM
BEHAVIOR:       DEVIATES
Failure:
- Save button renders correctly but no longer submits.
```
Prefer actionable differences over generic scores.

## Final Rule
Required scope is complete only when it is `BUILT`, visually `CONFORM`, behaviorally `CONFORM`, new intended functionality works, existing required functionality survives, and no material performance regression is introduced.
