import { dirname, resolve } from "node:path";
import { readFile } from "node:fs/promises";

import { getPluginApi } from "@vitejs/plugin-rsc";
import { parseAstAsync, transformWithOxc, type Plugin, type ResolvedConfig } from "vite";

const registry = "virtual:effront/server-fn-codecs";
const prefix = "virtual:effront/server-fn-codec/";
type Program = Awaited<ReturnType<typeof parseAstAsync>>;
type Statement = Program["body"][number];
type Expression = Extract<Statement, { type: "ExpressionStatement" }>["expression"];

export async function extractServerFnCodecs(
  source: string,
  filename: string,
  registeredNames: readonly string[] = [],
) {
  const { code } = await transformWithOxc(source, filename);
  const ast = await parseAstAsync(code);
  const imports = new Map<string, { from: string; name: string }>();
  const definitions = new Map<string, Expression>();
  const used = new Set<string>();
  for (const statement of ast.body) {
    if (statement.type === "ImportDeclaration") {
      for (const spec of statement.specifiers) {
        if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier") {
          imports.set(spec.local.name, {
            from: String(statement.source.value),
            name: spec.imported.name,
          });
        }
      }
    }
    if (statement.type === "VariableDeclaration" && statement.kind === "const") {
      for (const decl of statement.declarations) {
        if (decl.id.type === "Identifier" && decl.init) definitions.set(decl.id.name, decl.init);
      }
    }
  }
  const unsupported = (): never => {
    throw new Error(
      `Unsupported ServerFn codec in ${filename}. Import complex codecs from a browser-safe .codec module.`,
    );
  };
  // Emit only codec expressions. Server imports, initializers and handlers never enter this module.
  function emit(expr: Expression): string {
    switch (expr.type) {
      case "Identifier": {
        const binding = imports.get(expr.name);
        if (binding && (binding.from === "effect" || /\.codec(?:\.[jt]s)?$/.test(binding.from))) {
          used.add(expr.name);
          return expr.name;
        }
        const declaration = definitions.get(expr.name);
        return declaration ? emit(declaration) : unsupported();
      }
      case "Literal":
        return JSON.stringify(expr.value);
      case "MemberExpression":
        if (!expr.computed && expr.property.type === "Identifier" && expr.object.type !== "Super")
          return `${emit(expr.object)}.${expr.property.name}`;
        break;
      case "CallExpression":
        if (expr.callee.type !== "Super")
          return `${emit(expr.callee)}(${expr.arguments.map((arg) => (arg.type === "SpreadElement" ? unsupported() : emit(arg))).join(",")})`;
        break;
      case "ArrayExpression":
        return `[${expr.elements.map((item) => (item && item.type !== "SpreadElement" ? emit(item) : unsupported())).join(",")}]`;
      case "ObjectExpression":
        return `{${expr.properties
          .map((prop) => {
            if (prop.type !== "Property" || prop.computed) return unsupported();
            const key =
              prop.key.type === "Identifier"
                ? prop.key.name
                : prop.key.type === "Literal"
                  ? prop.key.value
                  : unsupported();
            return `${JSON.stringify(key)}:${emit(prop.value)}`;
          })
          .join(",")}}`;
    }
    return unsupported();
  }
  const entries: string[] = [];
  const nativeEntry = (name: string) => entries.push(`[${JSON.stringify(name)}, undefined]`);
  for (const statement of ast.body) {
    if (
      statement.type === "ExportDefaultDeclaration" &&
      (statement.declaration.type === "FunctionDeclaration" ||
        statement.declaration.type === "ArrowFunctionExpression") &&
      statement.declaration.async
    ) {
      nativeEntry("default");
    }
    if (
      statement.type === "ExportNamedDeclaration" &&
      statement.declaration?.type === "FunctionDeclaration" &&
      statement.declaration.async &&
      statement.declaration.id
    ) {
      nativeEntry(statement.declaration.id.name);
    }
    if (
      statement.type !== "ExportNamedDeclaration" ||
      statement.declaration?.type !== "VariableDeclaration"
    )
      continue;
    for (const decl of statement.declaration.declarations) {
      const call = decl.init;
      if (
        decl.id.type === "Identifier" &&
        (call?.type === "ArrowFunctionExpression" || call?.type === "FunctionExpression") &&
        call.async
      ) {
        nativeEntry(decl.id.name);
      }
      if (
        decl.id.type !== "Identifier" ||
        call?.type !== "CallExpression" ||
        call.callee.type !== "MemberExpression"
      )
        continue;
      const { object, property } = call.callee;
      if (
        property.type !== "Identifier" ||
        property.name !== "make" ||
        object.type !== "MemberExpression" ||
        object.property.type !== "Identifier" ||
        object.property.name !== "ServerFn"
      )
        continue;
      const options = call.arguments[0];
      if (options?.type !== "ObjectExpression") return unsupported();
      const fields = new Map<string, Expression>();
      for (const prop of options.properties) {
        if (prop.type !== "Property" || prop.computed || prop.key.type !== "Identifier")
          return unsupported();
        fields.set(prop.key.name, prop.value);
      }

      const input = fields.get("clientInput") ?? fields.get("input");
      const output = fields.get("clientOutput") ?? fields.get("output");
      if (!input || !output) return unsupported();
      const form = fields.get("formInput");
      entries.push(
        `[${JSON.stringify(decl.id.name)}, {input:${emit(input)},output:${emit(output)}${form ? ",formInput:" + emit(form) : ""}}]`,
      );
    }
  }
  // Inline native actions are hoisted by plugin-rsc and have no source export declaration.
  const moduleDirective = ast.body[0];
  if (
    !(
      moduleDirective?.type === "ExpressionStatement" &&
      moduleDirective.expression.type === "Literal" &&
      moduleDirective.expression.value === "use server"
    )
  ) {
    for (const name of registeredNames) if (/^\$\$hoist_\d+(?:_|$)/.test(name)) nativeEntry(name);
  }
  const lines = [...used].map((local) => {
    const binding = imports.get(local)!;
    return `import { ${binding.name} as ${local} } from ${JSON.stringify(binding.from)};`;
  });
  return [...lines, `export default new Map([${entries.join(",")}]);`].join("\n");
}

export function serverFnCodecs(): Plugin {
  let config: ResolvedConfig;
  return {
    name: "effront:server-fn-codecs",
    configResolved(resolved) {
      config = resolved;
    },
    resolveId(id) {
      if (id === registry || id.startsWith(prefix)) return "\0" + id;
      return null;
    },
    async load(id) {
      const references = getPluginApi(config)?.manager.serverReferences;
      if (id === "\0" + registry && references) {
        const importModule =
          config.command === "build"
            ? `const loaders = new Map([${[...references.metaMap.values()].map((ref) => `[${JSON.stringify(ref.referenceKey)}, () => import(${JSON.stringify(prefix + encodeURIComponent(ref.referenceKey))})]`).join(",")}]); const load = key => loaders.get(key)?.();`
            : `const load = key => import(/* @vite-ignore */ ${JSON.stringify(config.base + "@id/" + prefix)} + encodeURIComponent(key));`;
        return `${importModule}\nexport async function lookup(id) { const [key,name] = id.split("#"); const table = (await load(key))?.default; if (!table?.has(name)) throw new TypeError("Missing Server Function codec metadata for " + id); return table.get(name); }`;
      }
      if (!id.startsWith("\0" + prefix) || !references) return;
      const key = decodeURIComponent(id.slice(prefix.length + 1));
      const meta = references.findByReferenceKey(key);
      if (!meta) throw new Error("Unknown Server Function reference");
      this.addWatchFile(meta.importId);
      const result = await extractServerFnCodecs(
        await readFile(meta.importId, "utf8"),
        meta.importId,
        meta.exportNames,
      );
      // Resolve shared codec imports against the owning module, not the virtual registry.
      return result.replaceAll(
        /from "(\.[^"]+)"/g,
        (_, specifier: string) =>
          "from " + JSON.stringify(resolve(dirname(meta.importId), specifier)),
      );
    },
  };
}
