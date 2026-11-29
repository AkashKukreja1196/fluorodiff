import ts from 'typescript';
import {
  AnalysisLimitsSchema,
  FullRepoAnalyzeInputSchema,
  type AnalysisLimits,
  type FullRepoAnalyzeInput,
  type ParsedFullRepoAnalyzeInput,
} from '../schema/input.js';
import { canonicalizeDiffForHash, parseUnifiedDiff, type DiffIndex } from './diff.js';
import { buildImportGraph, type ImportGraph } from './imports.js';
import { isTypeScriptOrJsFile, normalizeRepoPath } from './path.js';
import { detectPolicyFilesModified, type PolicyDetectionResult } from './policy.js';
import { sha256Hex } from '../hash.js';

export interface FunctionSymbolEntry {
  file: string;
  name: string;
  node: ts.FunctionLikeDeclaration;
  exported: boolean;
}

export interface IntraPrSymbolTable {
  /** file -> functionName -> FunctionSymbolEntry */
  byFile: Map<string, Map<string, FunctionSymbolEntry>>;
  /** file -> exportedName -> FunctionSymbolEntry */
  exportsByFile: Map<string, Map<string, FunctionSymbolEntry>>;
}

export interface SharedAnalysisContext {
  input: ParsedFullRepoAnalyzeInput;
  limits: AnalysisLimits;
  diffIndex: DiffIndex;
  diffSha256: string;
  files: Map<string, string>;
  specsDirFiles: Map<string, string>;
  sourceFiles: Map<string, ts.SourceFile>;
  program: ts.Program | null;
  typeChecker: ts.TypeChecker | null;
  importGraph: ImportGraph;
  symbolTable: IntraPrSymbolTable;
  policyDetection: PolicyDetectionResult;
  truncated: boolean;
  truncatedReason?: string;
  deadlineMs: number;
}

/**
 * Checks whether the analysis context has exceeded its configured deadline.
 * Marks `ctx.truncated` and `ctx.truncatedReason` on first timeout.
 */
export function isDeadlineExceeded(ctx: SharedAnalysisContext): boolean {
  if (Date.now() > ctx.deadlineMs) {
    if (!ctx.truncated) {
      ctx.truncated = true;
      ctx.truncatedReason = `Analysis deadline exceeded (${ctx.limits.timeoutMs}ms)`;
    }
    return true;
  }
  return false;
}

function getScriptKind(fileName: string): ts.ScriptKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (lower.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}

function hasExportModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function hasDefaultModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword));
}

function buildIntraPrSymbolTable(sourceFiles: ReadonlyMap<string, ts.SourceFile>): IntraPrSymbolTable {
  const byFile = new Map<string, Map<string, FunctionSymbolEntry>>();
  const exportsByFile = new Map<string, Map<string, FunctionSymbolEntry>>();

  for (const [file, sf] of sourceFiles.entries()) {
    const localMap = new Map<string, FunctionSymbolEntry>();
    const exportMap = new Map<string, FunctionSymbolEntry>();
    byFile.set(file, localMap);
    exportsByFile.set(file, exportMap);

    const register = (name: string, fn: ts.FunctionLikeDeclaration, exported: boolean, isDefault = false): void => {
      const entry: FunctionSymbolEntry = { file, name, node: fn, exported };
      localMap.set(name, entry);
      if (exported) {
        exportMap.set(isDefault ? 'default' : name, entry);
        if (name !== 'default') {
          exportMap.set(name, entry);
        }
      }
    };

    const visit = (node: ts.Node): void => {
      if (ts.isFunctionDeclaration(node) && node.body) {
        const exported = hasExportModifier(node);
        const isDefault = hasDefaultModifier(node);
        const name = node.name ? node.name.text : isDefault ? 'default' : '';
        if (name) {
          register(name, node, exported, isDefault);
        }
      } else if (ts.isVariableStatement(node)) {
        const exported = hasExportModifier(node);
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer) {
            if (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) {
              register(decl.name.text, decl.initializer, exported);
            }
          }
        }
      } else if (ts.isMethodDeclaration(node) && node.body && ts.isIdentifier(node.name)) {
        register(node.name.text, node, false);
      } else if (ts.isExportAssignment(node) && !node.isExportEquals) {
        if (ts.isIdentifier(node.expression)) {
          const existing = localMap.get(node.expression.text);
          if (existing) {
            exportMap.set('default', { ...existing, exported: true });
          }
        } else if (ts.isArrowFunction(node.expression) || ts.isFunctionExpression(node.expression)) {
          register('default', node.expression, true, true);
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(sf);
  }

  return { byFile, exportsByFile };
}

/**
 * Creates a single-pass virtual TypeScript CompilerHost + Program.
 * Works identically in Node and Browser Web Workers (zero node:fs calls).
 */
function createVirtualProgram(
  sourceFiles: Map<string, ts.SourceFile>,
  mode: 'mode-a' | 'mode-b',
): { program: ts.Program; typeChecker: ts.TypeChecker } {
  const rootNames = Array.from(sourceFiles.keys()).sort();

  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: true,
    checkJs: false,
    noEmit: true,
    skipLibCheck: true,
    noLib: true,
    noResolve: mode === 'mode-b',
    jsx: ts.JsxEmit.ReactJSX,
  };

  const host: ts.CompilerHost = {
    getSourceFile: (fileName: string): ts.SourceFile | undefined => {
      const norm = normalizeRepoPath(fileName);
      return sourceFiles.get(norm);
    },
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getDirectories: () => [],
    fileExists: (fileName: string): boolean => sourceFiles.has(normalizeRepoPath(fileName)),
    readFile: (fileName: string): string | undefined => sourceFiles.get(normalizeRepoPath(fileName))?.text,
    getCanonicalFileName: (fileName: string) => normalizeRepoPath(fileName),
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    getDefaultLibFileName: () => 'lib.d.ts',
  };

  const program = ts.createProgram(rootNames, compilerOptions, host);
  const typeChecker = program.getTypeChecker();
  return { program, typeChecker };
}

/**
 * Builds the immutable SharedAnalysisContext once per PR scan.
 * All 4 layers read from this single-pass context.
 */
export async function createSharedAnalysisContext(
  rawInput: FullRepoAnalyzeInput,
  extraProtectedGlobs: readonly string[] = [],
): Promise<SharedAnalysisContext> {
  const input = FullRepoAnalyzeInputSchema.parse(rawInput);
  const limits = AnalysisLimitsSchema.parse(input.limits ?? {});
  const deadlineMs = Date.now() + limits.timeoutMs;

  // Normalize and sort file map deterministically
  const normalizedEntries = Object.entries(input.files)
    .map(([k, v]) => [normalizeRepoPath(k), v] as const)
    .filter(([k]) => k.length > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));

  const files = new Map<string, string>();
  let truncated = false;
  let truncatedReason: string | undefined;

  for (const [filePath, content] of normalizedEntries) {
    if (files.size >= limits.maxFiles) {
      truncated = true;
      truncatedReason = `Exceeded maxFiles limit (${limits.maxFiles})`;
      break;
    }
    const byteLength = new TextEncoder().encode(content).byteLength;
    if (byteLength > limits.maxFileBytes) {
      truncated = true;
      truncatedReason = `File ${filePath} exceeded maxFileBytes (${limits.maxFileBytes})`;
      continue;
    }
    files.set(filePath, content);
  }

  // Normalize specsDirFiles deterministically
  const specsDirFiles = new Map<string, string>();
  for (const [k, v] of Object.entries(input.specsDirFiles).sort((a, b) => a[0].localeCompare(b[0]))) {
    const norm = normalizeRepoPath(k);
    if (norm) specsDirFiles.set(norm, v);
  }

  const diffIndex = parseUnifiedDiff(input.diffText);
  const canonicalDiff = canonicalizeDiffForHash(input.diffText, diffIndex);
  const diffSha256 = await sha256Hex(canonicalDiff);

  const policyDetection = detectPolicyFilesModified(
    diffIndex,
    input.policyFilesModified,
    extraProtectedGlobs,
  );

  // Parse all TS/JS files once into ts.SourceFile
  const sourceFiles = new Map<string, ts.SourceFile>();
  for (const [filePath, content] of files.entries()) {
    if (Date.now() > deadlineMs) {
      truncated = true;
      truncatedReason = `Analysis deadline exceeded (${limits.timeoutMs}ms)`;
      break;
    }
    if (!isTypeScriptOrJsFile(filePath)) continue;
    const sf = ts.createSourceFile(
      filePath,
      content,
      ts.ScriptTarget.ES2022,
      true,
      getScriptKind(filePath),
    );
    sourceFiles.set(filePath, sf);
  }

  let program: ts.Program | null = null;
  let typeChecker: ts.TypeChecker | null = null;
  if (sourceFiles.size > 0) {
    const created = createVirtualProgram(sourceFiles, input.mode);
    program = created.program;
    typeChecker = created.typeChecker;
  }

  const knownFiles = new Set<string>(files.keys());
  const importGraph = buildImportGraph(sourceFiles, knownFiles);
  const symbolTable = buildIntraPrSymbolTable(sourceFiles);

  return {
    input,
    limits,
    diffIndex,
    diffSha256,
    files,
    specsDirFiles,
    sourceFiles,
    program,
    typeChecker,
    importGraph,
    symbolTable,
    policyDetection,
    truncated,
    truncatedReason,
    deadlineMs,
  };
}
