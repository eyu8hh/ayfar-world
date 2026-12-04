# AYFAR WORLD — Design system

## Visual direction
A quiet, intimate editorial identity: warm ivory surfaces, deep burgundy ink, restrained rose accents, and botanical green. Premium through typography, rhythm, contrast, and restraint—not decorative gradients or excessive glass effects.

## Language and layout
- Arabic-first with RTL as the default.
- English is reserved for short eyebrow labels, section metadata, and the AYFAR wordmark when it improves hierarchy.
- Keep all controls and reading flows clear in Arabic.
- Design mobile-first for 360–390px, then expand naturally.

## Semantic color roles
Use CSS custom properties as the source of truth:
- Primary ink / primary action: burgundy (#70243f).
- Accent: rose/pink (#e7a0b5), used for emphasis, never as low-contrast body text.
- Secondary accent / success: green (#47765c), with dark enough foreground text.
- Surfaces: warm ivory and near-white.
- Muted text: dark warm neutral; avoid pale grey for important copy.
- Borders: soft neutral, visible around controls.

## Accessibility requirements
- Normal text must meet WCAG AA contrast (4.5:1); large text at least 3:1.
- Never communicate status by color alone.
- Keep visible focus indicators and minimum 44px touch targets.
- Respect prefers-reduced-motion.
- Prefer native buttons, links, labels, and form controls.
- Test login, home, games, letters, shared stars, and plans after token changes.

## Motion
Short, purposeful transitions only. Motion should clarify state changes; no decorative continuous animation. Keep all functionality with reduced motion.

## Unified implementation tokens

The active visual layer is `css/ayfar-design-refresh.css`, loaded after the existing component styles so the final appearance is predictable without replacing the existing HTML or interaction modules.

### Foundations
- Wine: `#3f1c2b` / `#60253d` / `#702b48` for primary text, headings, and actions.
- Rose: `#c87994` / `#f0d5df` / `#faedf1` for emotional emphasis and soft surfaces.
- Botanical green: `#355b45` / `#47765c` / `#edf4ed` for positive and shared states.
- Warm surfaces: `#fffaf5` page paper, `#fffdfb` cards, `#f8f1ee` muted surfaces.
- Text: `#492b38` primary and `#786671` secondary; borders: `#e8d9de`.

### Layout and components
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 px.
- Radius scale: 12 / 17 / 22 / 27 px.
- Touch targets: minimum 44 px for primary interactive controls.
- Cards use clear borders and restrained shadows; avoid stacking gradients, glass effects, and decorative motion.
- Small screens at 360–390 px are the baseline; narrower layouts receive tighter gutters and card spacing.

### Role expression
The shared structure and content remain consistent for both users. Role-specific expression must remain subtle and must never imply different access rights beyond the established product rules.

### Release rule
The design layer is an additive CSS override. Keep the original stylesheets and component behavior intact until screenshot comparison and regression tests prove that a consolidation or deletion is safe.

### Connection status
The home header connection indicator is backed by `js/connection-status.js`. It verifies both browser connectivity and the authenticated user's profile reachability in Supabase. States are checking, online, offline, and verification error. It refreshes on reconnect and when a hidden tab becomes visible after the freshness window; it does not poll continuously. On logout it returns to the idle state.
