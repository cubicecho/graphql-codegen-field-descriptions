# Configure the output

Choose which types are included, what the emitted names are, and whether the map is `as const`.

```ts
// codegen.ts
import type { FieldDescriptionsPluginConfig } from '@cubicecho/graphql-codegen-field-descriptions';
import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: './schema.graphql',
  generates: {
    './src/__generated__/descriptions.ts': {
      plugins: ['@cubicecho/graphql-codegen-field-descriptions'],
      config: {
        exportName: 'Docs',
        includeInputObjects: true,
      } satisfies FieldDescriptionsPluginConfig,
    },
  },
};

export default config;
```

`CodegenConfig` types `config` loosely and the plugin ignores keys it doesn't know, so `satisfies` is what catches a misspelled option.

| Option | Default | Effect |
| --- | --- | --- |
| `exportName` | `'FieldDescriptions'` | Name of the emitted const |
| `typeName` | `'FieldDescriptionMap'` | Name of the emitted `typeof` alias; `false` leaves the alias out |
| `includeInterfaces` | `true` | Include interface types |
| `includeInputObjects` | `false` | Include input object types |
| `asConst` | `true` | Emit `as const`: values are string literal types and the map is readonly |

To keep a default, leave the key out or pass `undefined`.

## Names are checked

`exportName` and `typeName` go into the output as they are. Before generating, codegen calls the plugin's `validate`, which rejects a string that doesn't match `/^[A-Za-z_$][A-Za-z0-9_$]*$/`:

```text
[field-descriptions] `exportName` must be a valid TypeScript identifier, got: "a b"
```

The check is on the characters only. A reserved word such as `class` passes it and generates a file that doesn't compile.

## `asConst`

With `asConst: false` each value is a mutable `string` instead of a literal. The keys don't change: a type or field that isn't in the map is still a type error. Use it when the literal types of a large map are unwanted.
