// Turn the public response interfaces into OpenAPI 3.1 component schemas at build time.
import { readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const file = new URL('../../../packages/contracts/src/index.ts', import.meta.url);
const source = ts.createSourceFile('index.ts', readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
const schemas = {};
const refs = new Set();
const aliases = new Map();

function reference(name) {
  refs.add(name);
  return { $ref: '#/components/schemas/' + name };
}

function objectSchema(members) {
  const properties = {};
  const required = [];
  for (const member of members) {
    if (!ts.isPropertySignature(member) || !member.type) throw new Error('Unsupported contract property');
    const key = member.name.getText(source);
    properties[key] = schema(member.type);
    if (!member.questionToken) required.push(key);
  }
  return { type: 'object', properties, required };
}

function schema(node) {
  if (ts.isArrayTypeNode(node)) return { type: 'array', items: schema(node.elementType) };
  if (ts.isTypeLiteralNode(node)) return objectSchema(node.members);
  if (ts.isTypeReferenceNode(node)) return reference(node.typeName.getText(source));
  if (ts.isUnionTypeNode(node)) {
    const options = node.types.map(schema);
    return options.every(item => 'const' in item)
      ? { enum: options.map(item => item.const) }
      : { anyOf: options };
  }
  if (ts.isLiteralTypeNode(node)) {
    if (node.literal.kind === ts.SyntaxKind.NullKeyword) return { type: 'null' };
    if (ts.isStringLiteral(node.literal)) return { const: node.literal.text };
  }
  const text = node.getText(source);
  if (['string', 'number', 'boolean'].includes(text)) return { type: text };
  throw new Error('Unsupported contract type: ' + text);
}

for (const node of source.statements) {
  if (ts.isInterfaceDeclaration(node)) {
    const own = objectSchema(node.members);
    const bases = node.heritageClauses?.flatMap(c => c.types.map(t => reference(t.expression.getText(source))));
    schemas[node.name.text] = bases?.length ? { allOf: [...bases, own] } : own;
  }
  if (ts.isTypeAliasDeclaration(node)) aliases.set(node.name.text, node.type);
}
// Only resolve aliases reached through public interfaces. Internal utility types stay private.
for (const name of refs) {
  if (aliases.has(name)) schemas[name] = schema(aliases.get(name));
  if (!Object.hasOwn(schemas, name)) throw new Error('Unresolved response schema: ' + name);
}
writeFileSync(new URL('../dist/contract-schemas.json', import.meta.url), JSON.stringify(schemas));
