---
paths:
  - "apps/web/src/**/*.tsx"
  - "apps/web/src/**/*.css"
---

# Styling

- Tailwind 4, configured in CSS. Design tokens are CSS variables declared under `@theme` in the global stylesheet; that file is the single source for colour, spacing, radius, type and motion.
- Use the token utility (`bg-surface`, `text-muted`, `rounded-md`, `gap-3`). No arbitrary value (`w-[437px]`, `text-[#333]`, `p-[13px]`) where a token exists. If a value is missing, add a token; a one-off arbitrary value needs a comment saying why it is not a token.
- No raw colour anywhere in a component: no hex, `rgb()`, or palette class like `bg-zinc-900`. Semantic tokens only, so light and dark both work by changing variables.
- Every component is checked in both themes. No `dark:` override that hard-codes a colour.
- Variants live with the primitive in `components/ui`. A feature composes primitives; it does not restyle one with a long class override. If you need a new variant, add it to the primitive.
- Class lists are static strings so Tailwind can see them. Conditional classes go through the shared class-merge helper; never build a class name by concatenation.
- Layout is flex and grid with `gap`. No margins on a component's outermost element; the parent owns spacing.
- The app shell (chat, preview, panels) is laid out with container queries and resizable panes, and holds no layout shift while a message streams: reserve space, do not reflow.
- Motion uses the duration and easing tokens, animates `transform` and `opacity` only, and is removed under `prefers-reduced-motion`.
- Focus is always visible: use the shared focus-ring utility, never `outline-none` alone.
- No inline `style` except for values computed at run time (a pane width, a transform).
