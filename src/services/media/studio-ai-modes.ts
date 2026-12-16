/** Preview-only model identities. Hybrid digest identifies the ordered pair, not a third weight file. */
export const STUDIO_AI_MODES = ["fast", "precise", "hybrid"] as const;
export type StudioAiMode = typeof STUDIO_AI_MODES[number];
export const STUDIO_AI_IDENTITIES = {
  fast: { model: "u2netp", sha256: "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8" },
  precise: { model: "birefnet-lite-512-fp32", sha256: "1cb0fb360dadd15af77c639085d77a9df67db0c64315560c3de005f676345ac2" },
  hybrid: { model: "hybrid-union-experimental", sha256: "2183d45b184acf94be1c67497489e299dc1f7c19c02686fb9f56548385ecc6b5" },
} as const;
export const STUDIO_AI_ENGINE_VERSION = "staiger-studio-segmentation-v3";
export function isStudioAiMode(value: unknown): value is StudioAiMode {
  return typeof value === "string" && STUDIO_AI_MODES.some(mode => mode === value);
}
