import { buildSchema, type GraphQLSchema } from 'graphql';
import { describe, expect, it } from 'vitest';
import { plugin, validate } from '../src/index.js';

const SCHEMA = buildSchema(/* GraphQL */ `
  """
  Something that can be looked up by id.
  """
  interface Node {
    """
    Stable, opaque identifier.
    """
    id: ID!
  }

  type InventoryItem implements Node {
    id: ID!

    """
    Quantity at which a restock is triggered.
    """
    reorderLevel: Int!

    "Human-readable label."
    name: String!

    quantity: Int!
  }

  type Warehouse {
    id: ID!
    name: String!
  }

  input ItemFilter {
    """
    Only items at or below their reorder level.
    """
    needsRestock: Boolean
  }

  enum Status {
    "Not shipped yet."
    PENDING
  }

  type Query {
    """
    All items, newest first.
    """
    items: [InventoryItem!]!
  }
`);

/** The plugin returns a string for a plain schema; narrow it for assertions. */
function run(schema: GraphQLSchema, config = {}): string {
  return plugin(schema, [], config) as string;
}

describe('plugin', () => {
  it('emits a const map of described object fields', () => {
    const output = run(SCHEMA);

    expect(output).toContain('export const FieldDescriptions = {');
    expect(output).toContain('"InventoryItem": {');
    expect(output).toContain('"reorderLevel": "Quantity at which a restock is triggered."');
    expect(output).toContain('"name": "Human-readable label."');
    expect(output).toContain('} as const;');
  });

  it('emits the typeof alias', () => {
    expect(run(SCHEMA)).toContain('export type FieldDescriptionMap = typeof FieldDescriptions;');
  });

  it('omits fields and types without descriptions', () => {
    const output = run(SCHEMA);

    // `quantity` has no description, and `Warehouse` has no described field at all.
    expect(output).not.toContain('quantity');
    expect(output).not.toContain('Warehouse');
  });

  it('skips introspection types', () => {
    expect(run(SCHEMA)).not.toContain('__Type');
  });

  it('includes interfaces by default and can drop them', () => {
    expect(run(SCHEMA)).toContain('"Node": {');
    expect(run(SCHEMA, { includeInterfaces: false })).not.toContain('"Node": {');
  });

  it('does not copy an interface description onto the implementing type', () => {
    const output = run(SCHEMA);
    const item = output.slice(output.indexOf('"InventoryItem"'), output.indexOf('"Node"'));

    expect(output).toContain('"id": "Stable, opaque identifier."');
    expect(item).toContain('"reorderLevel"');
    expect(item).not.toContain('"id"');
  });

  it('excludes input objects by default and can include them', () => {
    expect(run(SCHEMA)).not.toContain('ItemFilter');

    const output = run(SCHEMA, { includeInputObjects: true });
    expect(output).toContain('"ItemFilter": {');
    expect(output).toContain('"needsRestock": "Only items at or below their reorder level."');
  });

  it('ignores enum and scalar descriptions (fieldless types)', () => {
    expect(run(SCHEMA, { includeInputObjects: true })).not.toContain('PENDING');
  });

  it('sorts types by name', () => {
    const output = run(SCHEMA);
    expect(output.indexOf('"InventoryItem"')).toBeLessThan(output.indexOf('"Node"'));
    expect(output.indexOf('"Node"')).toBeLessThan(output.indexOf('"Query"'));
  });

  it('trims and escapes descriptions', () => {
    const schema = buildSchema(/* GraphQL */ `
      type Query {
        """
        A "quoted" line.
        Second line.
        """
        thing: String
      }
    `);

    expect(run(schema)).toContain('"thing": "A \\"quoted\\" line.\\nSecond line."');
  });

  it('drops whitespace-only descriptions', () => {
    const schema = buildSchema(`
      type Query {
        " "
        thing: String
      }
    `);

    expect(run(schema)).toContain('export const FieldDescriptions = {} as const;');
  });

  it('honors exportName, typeName and asConst', () => {
    const output = run(SCHEMA, { exportName: 'Docs', typeName: 'DocsMap', asConst: false });

    expect(output).toContain('export const Docs = {');
    expect(output).toContain('export type DocsMap = typeof Docs;');
    expect(output).not.toContain('as const');
  });

  it('keeps defaults when options are explicitly undefined', () => {
    const output = run(SCHEMA, {
      exportName: undefined,
      typeName: undefined,
      includeInterfaces: undefined,
      includeInputObjects: undefined,
      asConst: undefined,
    });

    expect(output).toContain('export const FieldDescriptions = {');
    expect(output).toContain('export type FieldDescriptionMap = typeof FieldDescriptions;');
    expect(output).toContain('"Node": {');
    expect(output).not.toContain('ItemFilter');
    expect(output).toContain('} as const;');
    expect(output).not.toContain('export const undefined');
  });

  it('omits the type alias when typeName is false', () => {
    expect(run(SCHEMA, { typeName: false })).not.toContain('export type');
  });

  it('emits an empty map for a schema with no descriptions', () => {
    const schema = buildSchema(/* GraphQL */ `
      type Query {
        thing: String
      }
    `);

    expect(run(schema)).toBe(
      [
        '// This file is auto-generated by @cubicecho/graphql-codegen-field-descriptions — do not edit.',
        'export const FieldDescriptions = {} as const;',
        '',
        'export type FieldDescriptionMap = typeof FieldDescriptions;',
        '',
      ].join('\n'),
    );
  });

  it('emits parseable TypeScript-ish JSON for the map body', () => {
    const output = run(SCHEMA);
    const body = output.slice(output.indexOf('{'), output.lastIndexOf('} as const;') + 1);

    // Strip trailing commas so the emitted object literal can be JSON-parsed.
    const parsed = JSON.parse(body.replace(/,(\s*[}\]])/g, '$1'));
    expect(parsed.InventoryItem.name).toBe('Human-readable label.');
    expect(parsed.Query.items).toBe('All items, newest first.');
  });
});

describe('validate', () => {
  it('accepts valid identifiers', async () => {
    await expect(validate(SCHEMA, [], { exportName: '_Docs$1' }, '', [])).resolves.toBeUndefined();
  });

  it('accepts an omitted config', async () => {
    await expect(validate(SCHEMA, [], {}, '', [])).resolves.toBeUndefined();
  });

  it('accepts typeName: false', async () => {
    await expect(validate(SCHEMA, [], { typeName: false }, '', [])).resolves.toBeUndefined();
  });

  it('rejects names that are not identifiers', async () => {
    await expect(validate(SCHEMA, [], { exportName: 'not valid' }, '', [])).rejects.toThrow(
      /must be a valid TypeScript identifier/,
    );
    await expect(validate(SCHEMA, [], { typeName: '1Map' as string }, '', [])).rejects.toThrow(
      /typeName/,
    );
  });
});
