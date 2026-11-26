import { z } from 'zod';

export const LayerIdSchema = z.enum(['L1', 'L2', 'L3', 'L4']);
export type LayerId = z.infer<typeof LayerIdSchema>;

export const GlyphSchema = z.enum(['◆', '▲', '✕', '⊘']);
export type Glyph = z.infer<typeof GlyphSchema>;

export const LAYER_META = {
  L3: { glyph: '✕', priority: 1, name: 'Unsafe Data Flow', token: '--fluoro-l3-taint' },
  L4: { glyph: '⊘', priority: 2, name: 'Silent Failure & Bypass', token: '--fluoro-l4-bypass' },
  L2: { glyph: '▲', priority: 3, name: 'Unasserted Coverage', token: '--fluoro-l2-illusion' },
  L1: { glyph: '◆', priority: 4, name: 'Out-of-Scope Bloat', token: '--fluoro-l1-scope' },
} as const;

export const LAYER_PRIORITY: Record<LayerId, number> = {
  L3: 1,
  L4: 2,
  L2: 3,
  L1: 4,
};

export function compareByLayerPriority(a: LayerId, b: LayerId): number {
  return LAYER_PRIORITY[a] - LAYER_PRIORITY[b];
}
