import "server-only";

import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { sha256 } from "./object-path.ts";

import { STUDIO_AI_IDENTITIES, STUDIO_AI_ENGINE_VERSION, type StudioAiMode } from "./studio-ai-modes.ts";
import type { StudioPreset, StudioRenderSettings } from "./studio-preview-settings.ts";
export const STUDIO_MODEL = "birefnet-general" as const;
export const STUDIO_MODEL_SHA256 = "58f621f00f5d756097615970a88a791584600dcf7c45b18a0a6267535a1ebd3c";
export const STUDIO_MODEL_MD5 = "7a35a0141cbbc80de11d9c9a28f52697";
export const STUDIO_ENGINE_VERSION = "staiger-studio-segmentation-v2";
export type StudioSegmentationMetrics = {
  engine_version: string;
  model: string;
  model_sha256: string;
  model_bytes: number;
  providers: string[];
  threads: { intra_op: number; inter_op: number };
  width: number;
  height: number;
  inference_seconds: number;
  session_init_seconds: number;
  mask_sha256: string;
  mask_bytes: number;
  process_rss_bytes: number;
  process_peak_working_set_bytes: number | null;
  available_memory_bytes_before: number;
};

export type StudioCompositionMetrics = {
  model: string;
  model_sha256: string;
  engine_version: string;
  preset: StudioPreset;
  logo_enabled: boolean;
  position: StudioRenderSettings["position"];
  logo_width_percent: number;
  opacity_percent: number;
  margin_percent: number;
  width: number;
  height: number;
  output_sha256: string;
  output_bytes: number;
};

export type StudioWorkerErrorCode =
  | "busy" | "cancelled" | "timeout" | "configuration" | "model_unavailable"
  | "dependency_missing" | "image_decode" | "invalid_logo" | "memory_pressure"
  | "subprocess_failed" | "segmentation_failed" | "composition_failed"
  | "temporary_storage" | "artifact_invalid" | "output_invalid";

export class StudioWorkerError extends Error {
  readonly code: StudioWorkerErrorCode;
  constructor(code:StudioWorkerErrorCode){super(code);this.code=code}
}

function parseWorkerCode(stderr: string): StudioWorkerErrorCode {
  const match = stderr.match(/\{\s*"error"\s*:\s*"([a-z_]+)"\s*\}/);
  const candidates: StudioWorkerErrorCode[] = ["busy", "configuration", "model_unavailable", "dependency_missing", "image_decode", "invalid_logo", "memory_pressure", "segmentation_failed", "composition_failed", "temporary_storage", "artifact_invalid"];
  if (match && candidates.includes(match[1] as StudioWorkerErrorCode)) return match[1] as StudioWorkerErrorCode;
  if (/ModuleNotFoundError|ImportError/.test(stderr)) return "dependency_missing";
  if (/MemoryError|bad_alloc|out of memory/i.test(stderr)) return "memory_pressure";
  return "subprocess_failed";
}

async function runWorker(args: string[], input: { signal?: AbortSignal; timeoutMs: number; stage: string }): Promise<string> {
  const python = process.env.STAIGER_STUDIO_PYTHON;
  if (!python || !isAbsolute(python)) throw new StudioWorkerError("configuration");
  const workerPath = join(process.cwd(), "scripts", "studio-worker", "worker.py");
  try { await Promise.all([access(python), access(workerPath)]); }
  catch { throw new StudioWorkerError("configuration"); }
  if (input.signal?.aborted) throw new StudioWorkerError("cancelled");

  const workerEnv: NodeJS.ProcessEnv = { NODE_ENV:"production", ...Object.fromEntries(["SystemRoot","PATH","TEMP","TMP","USERPROFILE","LOCALAPPDATA"].map(k=>[k,process.env[k]])), OMP_NUM_THREADS: "2" };
  delete workerEnv.MODEL_CHECKSUM_DISABLED;
  return new Promise<string>((resolve, reject) => {
    const child = spawn(python, ["-I", workerPath, ...args], { cwd: process.cwd(), windowsHide: true, env: workerEnv, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let reason: StudioWorkerErrorCode | null = null;
    let settled = false;
    const timer = setTimeout(() => { reason = "timeout"; child.kill(); }, input.timeoutMs);
    const onAbort = () => { reason = "cancelled"; child.kill(); };
    input.signal?.addEventListener("abort", onAbort, { once: true });
    if (input.signal?.aborted) onAbort();
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { if (stdout.length < 24_000) stdout += chunk.slice(0, 24_000 - stdout.length); });
    child.stderr.on("data", (chunk: string) => { if (stderr.length < 8_000) stderr += chunk.slice(0, 8_000 - stderr.length); });
    child.on("error", (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true; clearTimeout(timer); input.signal?.removeEventListener("abort", onAbort);
      const code: StudioWorkerErrorCode = error.code === "ENOENT" ? "configuration" : "subprocess_failed";
      console.error(JSON.stringify({ event: "studio_worker_error", stage: input.stage, code }));
      reject(new StudioWorkerError(code));
    });
    child.on("close", (exitCode, signal) => {
      if (settled) return;
      settled = true; clearTimeout(timer); input.signal?.removeEventListener("abort", onAbort);
      if (reason) { reject(new StudioWorkerError(reason)); return; }
      if (exitCode !== 0 || !stdout.trim()) {
        const code = parseWorkerCode(stderr);
        console.error(JSON.stringify({ event: "studio_worker_error", stage: input.stage, code, exitCode, signal }));
        reject(new StudioWorkerError(code));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

export async function segmentStudioLocally(input: {
  originalBytes: Buffer; mode: StudioAiMode; signal?: AbortSignal; timeoutMs?: number;
}): Promise<{ maskBytes: Buffer; metrics: StudioSegmentationMetrics }> {
  if (input.originalBytes.length < 1 || input.originalBytes.length > 20 * 1024 * 1024) throw new StudioWorkerError("image_decode");
  const directory = await mkdtemp(join(tmpdir(), "staiger-studio-segment-"));
  try {
    const sourcePath = join(directory, "source.bin");
    const maskPath = join(directory, "mask.png");
    await writeFile(sourcePath, input.originalBytes, { flag: "wx", mode: 0o600 });
    const modelHome = process.env.STAIGER_STUDIO_BENCHMARK_HOME || join(homedir(), "Documents", "STAIGER_BG_AI_BENCHMARK");
    if (!isAbsolute(modelHome)) throw new StudioWorkerError("configuration");
    const identity = STUDIO_AI_IDENTITIES[input.mode];
    const stdout = await runWorker(["segment-ai", sourcePath, maskPath, modelHome, input.mode], { signal: input.signal, timeoutMs: input.timeoutMs ?? 120_000, stage: "segment" });
    let metrics: StudioSegmentationMetrics;
    try { metrics = JSON.parse(stdout) as StudioSegmentationMetrics; } catch { throw new StudioWorkerError("output_invalid"); }
    const maskStat = await stat(maskPath).catch(() => { throw new StudioWorkerError("output_invalid"); });
    if (!maskStat.isFile() || maskStat.size < 1 || maskStat.size > 32 * 1024 * 1024) throw new StudioWorkerError("output_invalid");
    const maskBytes = await readFile(maskPath).catch(() => { throw new StudioWorkerError("output_invalid"); });
    if (metrics.engine_version !== STUDIO_AI_ENGINE_VERSION || metrics.model !== identity.model || metrics.model_sha256 !== identity.sha256
      || !Array.isArray(metrics.providers) || metrics.providers.length !== 1 || metrics.providers[0] !== "CPUExecutionProvider"
      || maskBytes.length < 1 || maskBytes.length > 32 * 1024 * 1024 || metrics.mask_bytes !== maskBytes.length || sha256(maskBytes) !== metrics.mask_sha256
      || !Number.isInteger(metrics.width) || !Number.isInteger(metrics.height) || metrics.width < 1 || metrics.height < 1 || metrics.width * metrics.height > 10_000_000) {
      throw new StudioWorkerError("output_invalid");
    }
    return { maskBytes, metrics };
  } finally { await rm(directory, { recursive: true, force: true }).catch(() => undefined); }
}

export async function composeStudioLocally(input: {
  originalBytes: Buffer; maskBytes: Buffer; logoPngBytes: Buffer; mode: StudioAiMode; settings: StudioRenderSettings; signal?: AbortSignal;
}): Promise<{ bytes: Buffer; sha256: string; width: number; height: number; metrics: StudioCompositionMetrics }> {
  if (input.originalBytes.length < 1 || input.originalBytes.length > 20 * 1024 * 1024 || input.maskBytes.length < 1 || input.maskBytes.length > 32 * 1024 * 1024) {
    throw new StudioWorkerError("artifact_invalid");
  }
  if (input.settings.includeLogo && (input.logoPngBytes.length < 1 || input.logoPngBytes.length > 512 * 1024)) throw new StudioWorkerError("invalid_logo");
  const directory = await mkdtemp(join(tmpdir(), "staiger-studio-compose-"));
  try {
    const sourcePath = join(directory, "source.bin");
    const maskPath = join(directory, "mask.png");
    const logoPath = join(directory, "logo.png");
    const outputPath = join(directory, "output.webp");
    await Promise.all([
      writeFile(sourcePath, input.originalBytes, { flag: "wx", mode: 0o600 }),
      writeFile(maskPath, input.maskBytes, { flag: "wx", mode: 0o600 }),
      ...(input.settings.includeLogo ? [writeFile(logoPath, input.logoPngBytes, { flag: "wx", mode: 0o600 })] : []),
    ]);
    const { preset, includeLogo, logoWidthPercent, opacityPercent, marginPercent } = input.settings;
    const identity = STUDIO_AI_IDENTITIES[input.mode];
    const stdout = await runWorker(["compose-ai", sourcePath, maskPath, outputPath, logoPath, preset, String(includeLogo),
      String(logoWidthPercent), String(opacityPercent), String(marginPercent),input.settings.position,input.mode],
    { signal: input.signal, timeoutMs: 30_000, stage: "compose" });
    let metrics: StudioCompositionMetrics;
    try { metrics = JSON.parse(stdout) as StudioCompositionMetrics; } catch { throw new StudioWorkerError("output_invalid"); }
    const outputStat = await stat(outputPath).catch(() => { throw new StudioWorkerError("output_invalid"); });
    if (!outputStat.isFile() || outputStat.size < 1 || outputStat.size > 20 * 1024 * 1024) throw new StudioWorkerError("output_invalid");
    const bytes = await readFile(outputPath).catch(() => { throw new StudioWorkerError("output_invalid"); });
    if (bytes.length < 1 || bytes.length > 20 * 1024 * 1024 || metrics.model !== identity.model || metrics.model_sha256 !== identity.sha256
      || metrics.engine_version !== STUDIO_AI_ENGINE_VERSION || metrics.preset !== preset || metrics.logo_enabled !== includeLogo
      || metrics.position !== input.settings.position || metrics.logo_width_percent !== logoWidthPercent || metrics.opacity_percent !== opacityPercent || metrics.margin_percent !== marginPercent
      || metrics.output_bytes !== bytes.length || sha256(bytes) !== metrics.output_sha256
      || !Number.isInteger(metrics.width) || !Number.isInteger(metrics.height) || metrics.width < 1 || metrics.height < 1 || metrics.width * metrics.height > 10_000_000) {
      throw new StudioWorkerError("output_invalid");
    }
    return { bytes, sha256: metrics.output_sha256, width: metrics.width, height: metrics.height, metrics };
  } finally { await rm(directory, { recursive: true, force: true }).catch(() => undefined); }
}
