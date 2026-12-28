---
paths:
  - "apps/**/*.ts"
  - "apps/**/*.tsx"
  - "packages/**/*.ts"
---

# TypeScript

- Strict mode stays on. No `any`, no `// @ts-ignore`; `// @ts-expect-error` needs a reason on the same line. No non-null `!` outside tests.
- No `as` to silence the compiler. Narrow with a type guard, or parse with zod. `as const` and `satisfies` are fine.
- Types that cross a boundary come from a zod schema with `z.infer`. Never write the type and the schema separately.
- Model states as discriminated unions and switch on the discriminant, with a `never` check in `default`, so a new variant fails the build where it is unhandled.
- A closed set of values is a union of literals or a zod enum, not `string`.
- Prefer `type` for data and unions. No `enum`, no namespaces, no default exports except where Next.js requires one.
- ESM only: `import`/`export`, `import type` for types, no `require`, no `__dirname` (use `import.meta`).
- Functions take an options object once there are more than two parameters. Return early; no nested ternaries.
- Errors: throw `Error` subclasses with a stable `code`; never throw strings. Catch only where you can handle or add context; never swallow.
- No floating promises. `await` it, return it, or mark it deliberately with `void` and a reason.
- Name things for what they are in the product (thread, run, version, preview), not for their type.
- No `utils.ts` or `helpers.ts` dumping grounds: a module is named for the one thing it does.
