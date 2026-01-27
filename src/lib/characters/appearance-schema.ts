import { z } from 'zod';

const UnitSchema = z.enum(['px', 'ratio']);

export const PanelGeometrySchema = z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    pageWidth: z.number().optional(),
    pageHeight: z.number().optional(),
    unit: UnitSchema.optional(),
});

export const BoundingBoxSchema = z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    unit: UnitSchema.optional(),
});

export const MaskSchema = z.object({
    points: z.array(z.object({ x: z.number(), y: z.number() })).min(3),
    unit: UnitSchema.optional(),
});

export const AppearanceEvidenceSchema = z.object({
    ocrText: z.string().optional().nullable(),
    cues: z.record(z.string(), z.unknown()).optional().nullable(),
    similarity: z.record(z.string(), z.number()).optional().nullable(),
    context: z.record(z.string(), z.unknown()).optional().nullable(),
}).passthrough();

export const CharacterAppearanceInputSchema = z.object({
    bbox: BoundingBoxSchema,
    mask: MaskSchema.optional().nullable(),
    cropUrl: z.string().min(1).optional().nullable(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    status: z.enum(['MATCHED', 'UNKNOWN', 'REVIEW']).optional(),
});

export type PanelGeometry = z.infer<typeof PanelGeometrySchema>;
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;
export type MaskGeometry = z.infer<typeof MaskSchema>;
export type AppearanceEvidencePayload = z.infer<typeof AppearanceEvidenceSchema>;
export type CharacterAppearanceInput = z.infer<typeof CharacterAppearanceInputSchema>;
