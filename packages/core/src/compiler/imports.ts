import ts from 'typescript';
import { normalizeRepoPath, resolveRelativePosix } from './path.js';

export interface ImportGraph {
  /** file -> directly imported local repo files (1-hop outgoing) */
  outgoing: Map<string, Set<string>>;
  /** file -> local repo files that directly import it (1-hop incoming) */
  incoming: Map<string, Set<string>>;
  /** file -> map of local identifier -> { targetFile, exportedName } */
  importBindings: Map<string, Map<string, { targetFile: string; exportedName: string }>>;
}

const RESOLVE_EXTENSIONS = [
  '',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '/index.ts',
  '/index.tsx',
  '/index.js',
  '/index.jsx',
];

/**
 * Resolves a relative or repo-local module specifier against the known file set.
 * Handles TS NodeNext `.js` -> `.ts` / `.tsx` extension remapping.
 */
export function resolveLocalModule(
  fromFile: string,
  specifier: string,
  knownFiles: ReadonlySet<string>,
): string | null {
  if (!specifier) return null;

  const candidates: string[] = [];

  if (specifier.startsWith('.')) {
    const base = resolveRelativePosix(fromFile, specifier);
    candidates.push(base);

    // Handle ESM TS convention: importing './foo.js' when actual file is './foo.ts' or './foo.tsx'
    if (/\.(?:js|jsx|mjs|cjs)$/i.test(base)) {
      const stem = base.replace(/\.(?:js|jsx|mjs|cjs)$/i, '');
      candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`, `${stem}.cts`);
    }
    for (const ext of RESOLVE_EXTENSIONS) {
      candidates.push(`${base}${ext}`);
    }
  } else if (specifier.startsWith('@/') || specifier.startsWith('~/')) {
    const stripped = normalizeRepoPath(specifier.slice(2));
    for (const ext of RESOLVE_EXTENSIONS) {
      candidates.push(`src/${stripped}${ext}`, `${stripped}${ext}`);
    }
  } else {
    return null;
  }

  for (const cand of candidates) {
    const norm = normalizeRepoPath(cand);
    if (knownFiles.has(norm)) {
      return norm;
    }
  }

  return null;
}

/**
 * Builds a single-pass 1-hop ImportGraph and ES import binding table
 * from parsed TypeScript SourceFiles.
 */
export function buildImportGraph(
  sourceFiles: ReadonlyMap<string, ts.SourceFile>,
  knownFiles: ReadonlySet<string>,
): ImportGraph {
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();
  const importBindings = new Map<string, Map<string, { targetFile: string; exportedName: string }>>();

  const addEdge = (from: string, to: string): void => {
    if (from === to) return;
    let out = outgoing.get(from);
    if (!out) {
      out = new Set();
      outgoing.set(from, out);
    }
    out.add(to);

    let inc = incoming.get(to);
    if (!inc) {
      inc = new Set();
      incoming.set(to, inc);
    }
    inc.add(from);
  };

  const addBinding = (
    from: string,
    localName: string,
    targetFile: string,
    exportedName: string,
  ): void => {
    let bindings = importBindings.get(from);
    if (!bindings) {
      bindings = new Map();
      importBindings.set(from, bindings);
    }
    bindings.set(localName, { targetFile, exportedName });
  };

  const orderedPaths = Array.from(sourceFiles.keys()).sort();

  for (const filePath of orderedPaths) {
    const sf = sourceFiles.get(filePath)!;
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text;
        const resolved = resolveLocalModule(filePath, spec, knownFiles);
        if (resolved) {
          addEdge(filePath, resolved);
          const clause = node.importClause;
          if (clause) {
            if (clause.name) {
              addBinding(filePath, clause.name.text, resolved, 'default');
            }
            if (clause.namedBindings) {
              if (ts.isNamedImports(clause.namedBindings)) {
                for (const el of clause.namedBindings.elements) {
                  const exportedName = el.propertyName ? el.propertyName.text : el.name.text;
                  addBinding(filePath, el.name.text, resolved, exportedName);
                }
              } else if (ts.isNamespaceImport(clause.namedBindings)) {
                addBinding(filePath, clause.namedBindings.name.text, resolved, '*');
              }
            }
          }
        }
      } else if (
        ts.isExportDeclaration(node) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const spec = node.moduleSpecifier.text;
        const resolved = resolveLocalModule(filePath, spec, knownFiles);
        if (resolved) {
          addEdge(filePath, resolved);
        }
      } else if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'require' &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0]!)
      ) {
        const resolved = resolveLocalModule(filePath, node.arguments[0]!.text, knownFiles);
        if (resolved) {
          addEdge(filePath, resolved);
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(sf);
  }

  return { outgoing, incoming, importBindings };
}
