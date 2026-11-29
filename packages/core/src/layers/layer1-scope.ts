import yaml from 'js-yaml';
import picomatch from 'picomatch';
import { z } from 'zod';
import { isDeadlineExceeded, type SharedAnalysisContext } from '../compiler/program.js';
import { normalizeRepoPath } from '../compiler/path.js';
import { computeFindingId, verifyWaiverChain } from '../hash.js';
import type { Finding, LayerAvailability, WaivedAuditEntry } from '../schema/report.js';
import { LAYER_META } from '../schema/tokens.js';

const NonEmptyString = z.string().trim().min(1);

const ScopeFeatureSchema = z.object({
  id: NonEmptyString.optional(),
  specPath: NonEmptyString.optional(),
  allowedGlobs: z.array(NonEmptyString).optional(),
  include: z.array(NonEmptyString).optional(),
  exclude: z.array(NonEmptyString).optional(),
});

const ScopeRulesSchema = z.object({
  maxImportHops: z.number().int().min(0).max(3).optional(),
  allowOneHopImports: z.boolean().optional(),
  protectedGlobs: z.array(NonEmptyString).optional(),
  excludeGlobs: z.array(NonEmptyString).optional(),
  allowedGlobs: z.array(NonEmptyString).optional(),
  features: z.array(ScopeFeatureSchema).optional(),
});

const ScopeBlockSchema = z.object({
  include: z.array(NonEmptyString).optional(),
  exclude: z.array(NonEmptyString).optional(),
  allowOneHopImports: z.boolean().optional(),
});

const TaintSourceEntrySchema = z.union([
  NonEmptyString,
  z.object({
    id: NonEmptyString.optional(),
    pattern: NonEmptyString,
    label: z.string().optional(),
  }),
]);

const TaintSinkEntrySchema = z.object({
  id: NonEmptyString.optional(),
  ruleId: NonEmptyString,
  pattern: NonEmptyString,
  severity: z.enum(['critical', 'high', 'medium', 'low']).default('critical'),
});

const TaintContractBlockSchema = z.object({
  maxCallDepth: z.number().int().min(1).max(3).optional(),
  sources: z.array(TaintSourceEntrySchema).optional(),
  sanitizers: z.array(NonEmptyString).optional(),
  sinks: z.array(TaintSinkEntrySchema).optional(),
});

export const FluoroContractJsonSchema = z.object({
  $schema: z.string().optional(),
  version: z.string().optional(),
  project: z.string().optional(),
  scopeRules: ScopeRulesSchema.optional(),
  scope: ScopeBlockSchema.optional(),
  taintContract: TaintContractBlockSchema.optional(),
  taint: TaintContractBlockSchema.optional(),
  waiverLogPath: z.string().optional(),
});

export type FluoroContractJson = z.infer<typeof FluoroContractJsonSchema>;

export interface ParsedKiroContract {
  hasSpecs: boolean;
  includeGlobs: string[];
  excludeGlobs: string[];
  protectedGlobs: string[];
  allowOneHopImports: boolean;
  customSources: string[];
  customSanitizers: string[];
  customSinks: Array<{ ruleId: string; pattern: string; severity: 'critical' | 'high' | 'medium' | 'low' }>;
  contractErrors: string[];
}

const FILE_SPAN_RE = /`([\w./*-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|yaml|yml))`/g;
const SECTION_HEADING_RE = /^##\s+(Scope|Files|Tasks)\b/i;
const ANY_H2_RE = /^##\s+/;

function extractFrontmatter(markdown: string): Record<string, unknown> | null {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match?.[1]) return null;
  try {
    const parsed = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function extractScopedCodeSpans(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const found: string[] = [];
  let inRelevantSection = false;

  for (const line of lines) {
    if (SECTION_HEADING_RE.test(line)) {
      inRelevantSection = true;
      continue;
    }
    if (ANY_H2_RE.test(line)) {
      inRelevantSection = false;
      continue;
    }
    if (!inRelevantSection) continue;

    FILE_SPAN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = FILE_SPAN_RE.exec(line)) !== null) {
      if (m[1]) {
        found.push(normalizeRepoPath(m[1]));
      }
    }
  }

  return found;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

/**
 * Parses `.kiro/specs/fluorodiff-contract.json` (primary) and merges `.kiro/specs/**\/*.md`
 * YAML frontmatter + scoped markdown code spans.
 * Supports both `scopeRules`/`taintContract` and `scope`/`taint` JSON contract shapes.
 */
export function parseKiroSpecs(specsDirFiles: ReadonlyMap<string, string>): ParsedKiroContract {
  const includeSet = new Set<string>();
  const excludeSet = new Set<string>();
  const protectedSet = new Set<string>();
  const customSources = new Set<string>();
  const customSanitizers = new Set<string>();
  const customSinks: ParsedKiroContract['customSinks'] = [];
  const contractErrors: string[] = [];
  let allowOneHopImports = true;

  if (specsDirFiles.size === 0) {
    return {
      hasSpecs: false,
      includeGlobs: [],
      excludeGlobs: [],
      protectedGlobs: [],
      allowOneHopImports: true,
      customSources: [],
      customSanitizers: [],
      customSinks: [],
      contractErrors: [],
    };
  }

  // 1. Primary contract: .kiro/specs/fluorodiff-contract.json (Zod-validated)
  for (const [rawPath, content] of specsDirFiles.entries()) {
    const norm = normalizeRepoPath(rawPath);
    if (!norm.endsWith('fluorodiff-contract.json')) continue;

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(content);
    } catch (err) {
      contractErrors.push(
        `Invalid JSON in ${norm}: ${err instanceof Error ? err.message : String(err)}`,
      );
      continue;
    }

    const parsed = FluoroContractJsonSchema.safeParse(rawJson);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ');
      contractErrors.push(`Invalid contract schema in ${norm}: ${issues}`);
      continue;
    }

    const data = parsed.data;

    // Shape A: { scopeRules: { allowOneHopImports, protectedGlobs, features: [{ allowedGlobs }] } }
    if (data.scopeRules) {
      const scopeRules = data.scopeRules;
      if (scopeRules.allowOneHopImports !== undefined) {
        allowOneHopImports = scopeRules.allowOneHopImports;
      }
      for (const g of scopeRules.protectedGlobs ?? []) protectedSet.add(g);
      for (const g of scopeRules.excludeGlobs ?? []) excludeSet.add(g);
      for (const g of scopeRules.allowedGlobs ?? []) includeSet.add(g);
      for (const feat of scopeRules.features ?? []) {
        for (const g of feat.allowedGlobs ?? []) includeSet.add(g);
        for (const g of feat.include ?? []) includeSet.add(g);
        for (const g of feat.exclude ?? []) excludeSet.add(g);
      }
    }

    // Shape B: { scope: { include, exclude, allowOneHopImports } }
    if (data.scope) {
      if (data.scope.allowOneHopImports !== undefined) {
        allowOneHopImports = data.scope.allowOneHopImports;
      }
      for (const g of data.scope.include ?? []) includeSet.add(g);
      for (const g of data.scope.exclude ?? []) excludeSet.add(g);
    }

    // Taint contracts (taintContract or taint)
    const taintObj = data.taintContract ?? data.taint;
    if (taintObj) {
      for (const s of taintObj.sources ?? []) {
        if (typeof s === 'string') customSources.add(s);
        else customSources.add(s.pattern);
      }
      for (const san of taintObj.sanitizers ?? []) customSanitizers.add(san);
      for (const sk of taintObj.sinks ?? []) {
        customSinks.push({ ruleId: sk.ruleId, pattern: sk.pattern, severity: sk.severity });
      }
    }
  }

  // 2. Merge .kiro/specs/**/*.md frontmatter and scoped code spans
  const sortedSpecPaths = Array.from(specsDirFiles.keys()).sort();
  for (const specPath of sortedSpecPaths) {
    if (!specPath.endsWith('.md')) continue;
    const content = specsDirFiles.get(specPath) ?? '';
    const fm = extractFrontmatter(content);
    if (fm) {
      const scope = fm.scope as Record<string, unknown> | undefined;
      if (scope && typeof scope === 'object') {
        if (typeof scope.allowOneHopImports === 'boolean') {
          allowOneHopImports = scope.allowOneHopImports;
        }
        for (const g of asStringArray(scope.include)) includeSet.add(g);
        for (const g of asStringArray(scope.exclude)) excludeSet.add(g);
      }
      const taint = fm.taint as Record<string, unknown> | undefined;
      if (taint && typeof taint === 'object') {
        for (const s of asStringArray(taint.sources)) customSources.add(s);
        for (const san of asStringArray(taint.sanitizers)) customSanitizers.add(san);
      }
    }

    for (const span of extractScopedCodeSpans(content)) {
      includeSet.add(span);
    }
  }

  return {
    hasSpecs: true,
    includeGlobs: Array.from(includeSet).sort(),
    excludeGlobs: Array.from(excludeSet).sort(),
    protectedGlobs: Array.from(protectedSet).sort(),
    allowOneHopImports,
    customSources: Array.from(customSources).sort(),
    customSanitizers: Array.from(customSanitizers).sort(),
    customSinks,
    contractErrors,
  };
}

export interface Layer1Result {
  findings: Finding[];
  waivedAuditLog: WaivedAuditEntry[];
  availability: LayerAvailability;
  contract: ParsedKiroContract;
}

export async function runLayer1Scope(ctx: SharedAnalysisContext): Promise<Layer1Result> {
  const contract = parseKiroSpecs(ctx.specsDirFiles);

  if (!contract.hasSpecs) {
    return {
      findings: [],
      waivedAuditLog: [],
      availability: {
        status: 'unavailable',
        reason: 'No .kiro/specs/ files found in repository',
      },
      contract,
    };
  }

  const includeMatchers = contract.includeGlobs.map((g) => picomatch(g, { dot: true }));
  const excludeMatchers = contract.excludeGlobs.map((g) => picomatch(g, { dot: true }));
  const matchesInclude = (p: string): boolean => includeMatchers.some((m) => m(p));
  const matchesExclude = (p: string): boolean => excludeMatchers.some((m) => m(p));

  const policySet = new Set(ctx.policyDetection.policyFilesModified);

  // Compute 1-hop import closure from in-scope files
  const oneHopAllowed = new Set<string>();
  if (contract.allowOneHopImports) {
    for (const file of ctx.files.keys()) {
      if (isDeadlineExceeded(ctx)) break;
      if (matchesInclude(file) && !matchesExclude(file)) {
        const directImports = ctx.importGraph.outgoing.get(file);
        if (directImports) {
          for (const target of directImports) {
            if (!matchesExclude(target) && !policySet.has(target)) {
              oneHopAllowed.add(target);
            }
          }
        }
      }
    }
  }

  // Verify waiver hash chain (fail-closed on tampered chain entries)
  const chainCheck = await verifyWaiverChain(ctx.input.waivers);
  const invalidWaiverSet = new Set(chainCheck.invalidWaiverIds);
  const now = Date.now();

  const findings: Finding[] = [];
  const waivedAuditLog: WaivedAuditEntry[] = [];

  for (const file of ctx.diffIndex.orderedFiles) {
    if (isDeadlineExceeded(ctx)) break;
    const content = ctx.files.get(file);
    if (content === undefined) continue;

    const diffInfo = ctx.diffIndex.files.get(file)!;
    const lineCount = Math.max(1, content.split(/\r?\n/).length);
    const anchorLine = Math.min(Math.max(1, diffInfo.firstChangedLine), lineCount);

    // 1. Policy file check (non-waivable via 1-hop; .kiro/** never allowed via include)
    if (policySet.has(file)) {
      const isKiroFile = file === '.kiro' || file.startsWith('.kiro/');
      const explicitlyIncludedNonKiro = !isKiroFile && matchesInclude(file);
      if (!explicitlyIncludedNonKiro) {
        const id = await computeFindingId('L1', 'FD-L1-02', file, anchorLine, 1, 'policy-tamper');
        findings.push({
          id,
          layer: 'L1',
          glyph: LAYER_META.L1.glyph,
          ruleId: 'FD-L1-02',
          severity: 'high',
          confidence: 'high',
          file,
          line: anchorLine,
          endLine: anchorLine,
          column: 1,
          title: 'Protected Policy / Governance File Modified',
          message: `File "${file}" is a protected governance or configuration file modified outside explicit spec authorization.`,
          remediation:
            'Revert edits to protected policy/governance files or obtain explicit human review outside the automated PR gate.',
          waived: false,
          autoRepairableInBrowser: false,
        });
        continue;
      }
    }

    // 2. Explicitly excluded file
    if (matchesExclude(file)) {
      const id = await computeFindingId('L1', 'FD-L1-01', file, anchorLine, 1, 'excluded-scope');
      findings.push({
        id,
        layer: 'L1',
        glyph: LAYER_META.L1.glyph,
        ruleId: 'FD-L1-01',
        severity: 'high',
        confidence: 'high',
        file,
        line: anchorLine,
        endLine: anchorLine,
        column: 1,
        title: 'Out-of-Scope Excluded File Modified',
        message: `File "${file}" matches an explicit exclusion glob in .kiro/specs/.`,
        remediation: 'Revert changes to this excluded file or update .kiro/specs/fluorodiff-contract.json.',
        waived: false,
        autoRepairableInBrowser: false,
      });
      continue;
    }

    // 3. In-scope or 1-hop allowed
    if (matchesInclude(file) || oneHopAllowed.has(file)) {
      continue;
    }

    // 4. Check audited MCP Elicitation waivers
    const matchingWaiver = ctx.input.waivers.find((w) => {
      if (invalidWaiverSet.has(w.waiverId)) return false;
      if (w.diffSha256 !== ctx.diffSha256) return false;
      if (w.expiresAt && Date.parse(w.expiresAt) <= now) return false;
      return picomatch(w.fileGlob, { dot: true })(file);
    });

    const id = await computeFindingId('L1', 'FD-L1-01', file, anchorLine, 1, 'out-of-scope');
    if (matchingWaiver) {
      findings.push({
        id,
        layer: 'L1',
        glyph: LAYER_META.L1.glyph,
        ruleId: 'FD-L1-01',
        severity: 'medium',
        confidence: 'high',
        file,
        line: anchorLine,
        endLine: anchorLine,
        column: 1,
        title: 'Out-of-Scope File (Waived)',
        message: `File "${file}" is outside .kiro/specs/ scope, waived by ${matchingWaiver.approvedBy} (${matchingWaiver.waiverId}).`,
        remediation: 'Audited waiver active for this diff.',
        waived: true,
        waiverId: matchingWaiver.waiverId,
        autoRepairableInBrowser: false,
      });
      waivedAuditLog.push({
        waiverId: matchingWaiver.waiverId,
        file,
        approvedBy: matchingWaiver.approvedBy,
        reason: matchingWaiver.reason,
        elicitationSessionId: matchingWaiver.elicitationSessionId,
      });
    } else {
      findings.push({
        id,
        layer: 'L1',
        glyph: LAYER_META.L1.glyph,
        ruleId: 'FD-L1-01',
        severity: 'medium',
        confidence: 'high',
        file,
        line: anchorLine,
        endLine: anchorLine,
        column: 1,
        title: 'Out-of-Scope Bloat Detected',
        message: `File "${file}" is not listed in .kiro/specs/ scope and is not a 1-hop import of any in-scope file.`,
        remediation:
          'Remove out-of-scope edits, add the file to .kiro/specs/fluorodiff-contract.json, or record an audited waiver via elicit_scope_waiver.',
        waived: false,
        autoRepairableInBrowser: false,
      });
    }
  }

  return {
    findings,
    waivedAuditLog,
    availability:
      contract.contractErrors.length > 0 && contract.includeGlobs.length === 0
        ? {
            status: 'degraded',
            reason: contract.contractErrors[0]!,
          }
        : {
            status: 'active',
            reason:
              contract.contractErrors.length > 0
                ? `Loaded ${ctx.specsDirFiles.size} spec file(s) with ${contract.includeGlobs.length} scope rule(s) (${contract.contractErrors[0]})`
                : `Loaded ${ctx.specsDirFiles.size} spec file(s) with ${contract.includeGlobs.length} scope rule(s)`,
          },
    contract,
  };
}
