# 0011. Style with CSS Modules and design tokens, with the breakpoint in one place

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The brief fixes the brand blue (`#0079c8`) and the mobile breakpoint (**600px**), provides
  two screenshots, and says the UI "does not have to be pixel perfect".
- The UI is small: a header, two category blocks and an actions row. Desktop and mobile
  differ in layout and decoration (plain columns versus bordered cards with a shadow).
- The styling should be easy to review, need no runtime, and keep the breakpoint from being
  duplicated across files.

## Options considered

1. **Tailwind CSS.** Fast to write, but it adds a build plugin and a large utility vocabulary to
   review, and the breakpoint would appear in every component's markup (`min-[601px]:…`).
2. **CSS-in-JS (styled-components or Emotion).** Has a runtime cost, and works awkwardly with
   React Server Components and streaming. That's unnecessary here.
3. **CSS Modules with CSS custom properties.** Built into Vite, scoped class names, zero
   runtime, and plain CSS that any reviewer can read.

## Decision

- Use **CSS Modules**: one `*.module.css` per component, next to the component.
- `src/styles/tokens.css` defines **design tokens** (colour, type, spacing, radius) and
  **responsive tokens** (layout direction, sizes, card border and shadow).
- The **only** media query in the app is in `tokens.css`. It's mobile-first, with
  `@media (width > 600px)` switching the responsive tokens for desktop, and the components
  only consume tokens. The range syntax means "mobile is 600px or less" exactly, which is
  verified by screenshots at 600px and 601px.
- Use the system font stack. Rendering differs slightly by platform, so headings may wrap
  differently, and `text-wrap: balance` keeps the lines even. No web font is shipped.
- Accessibility is built into the styles: a visible `:focus-visible` ring, colours checked for
  WCAG AA contrast (white on brand is 4.6:1), and "Hardcover only" is a `<button>` styled as a
  link, because it performs an action.

## Consequences

- There's no styling dependency or runtime, and the output CSS is about 3.4 kB.
- Changing the breakpoint or the card style means editing one file.
- Layout properties driven by variables (such as `flex-direction: var(--actions-direction)`)
  are slightly more indirect to read than inline media queries. Comments in `tokens.css`
  explain the pattern.
- If the design system grows (themes, many components), consider extracting the tokens into
  a shared package or adopting a token pipeline (for example Style Dictionary).
