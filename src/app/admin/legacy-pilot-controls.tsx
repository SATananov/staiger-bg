"use client";

import { useState } from "react";

const archiveSha256 = "3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d";
const batchSize = 4;
// The authenticated import endpoint returns source-rich dynamic summaries.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Payload = Record<string, any>;

export function LegacyPilotControls() {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Payload | null>(null);
  const [result, setResult] = useState<Payload | null>(null);
  const [recoveryResult, setRecoveryResult] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [progress, setProgress] = useState(0);

  async function request(body: Payload) {
    const response = await fetch("/api/admin/legacy/import", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const payload = await response.json() as Payload;
    if (!response.ok && response.status !== 207) throw new Error(String(payload.detail ?? payload.error ?? `HTTP ${response.status}`));
    return payload;
  }

  async function loadPreview() {
    setBusy(true); setError(null); setResult(null);
    try { setPreview(await request({ mode: "preview" })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Неуспешна заявка към локалния импорт."); }
    finally { setBusy(false); }
  }

  async function importAll() {
    setBusy(true); setError(null); setPreview(null); setResult(null); setProgress(cursor);
    const aggregate: Payload = { imported: 0, already_imported: 0, categories: 0, definitions: 0, specifications: 0,
      images: 0, documents: 0, unresolved: 0, failed: [], media_failures: [], outcomes: [], status: null };
    try {
      for (let offset = cursor; offset < 388; offset += batchSize) {
        const batch = await request({ mode: "import", full: true, offset, limit: batchSize, confirmArchiveSha256: archiveSha256 });
        for (const key of ["imported", "already_imported", "categories", "definitions", "specifications", "images", "documents", "unresolved"]) {
          aggregate[key] += Number(batch[key] ?? 0);
        }
        for (const key of ["failed", "media_failures", "outcomes"]) aggregate[key].push(...(Array.isArray(batch[key]) ? batch[key] : []));
        aggregate.status = batch.status;
        const next = Math.min(388, offset + Number(batch.progress?.processed ?? batchSize));
        setCursor(next); setProgress(next); setResult({ ...aggregate, progress: { current: next, total: 388 } });
      }
      setCursor(388);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Импортът прекъсна; повторното изпълнение е безопасно и може да продължи от текущата партида.");
    } finally { setBusy(false); }
  }

  async function recoverMissingMedia() {
    setBusy(true); setError(null); setRecoveryResult(null);
    try { setRecoveryResult(await request({ mode: "recover_missing_media_and_preserve_specs", confirmArchiveSha256: archiveSha256 })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Неуспешно възстановяване на липсващите медии."); }
    finally { setBusy(false); }
  }

  const previewTotals = preview?.totals as Payload | undefined;
  const outcomes = Array.isArray(result?.outcomes) ? result.outcomes as Payload[] : [];
  const failures = Array.isArray(result?.failed) ? result.failed as Payload[] : [];
  const mediaFailures = Array.isArray(result?.media_failures) ? result.media_failures as Payload[] : [];
  const status = result?.status as Payload | undefined;

  return <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
    <div><h2 className="text-lg font-semibold">M09 — пълен локален импорт</h2>
      <p className="mt-1 text-sm text-slate-600">388 наследени обяви се обработват на локални партиди по четири. Записите остават чернови; несигурните физически идентичности не се сливат автоматично.</p></div>
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={busy} onClick={loadPreview} className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 disabled:opacity-50">{busy ? "Работи…" : "Предварителен преглед"}</button>
      <button type="button" disabled={busy || cursor >= 388} onClick={importAll} className="rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? `Импортира ${progress} / 388…` : cursor ? `Продължи импорта от ${cursor}` : "Импортирай целия M09 каталог"}</button>
      <button type="button" disabled={busy} onClick={recoverMissingMedia} className="rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-950 disabled:opacity-50">{busy ? "Проверява връзките…" : "Възстанови липсващите медии и запази нерешените спецификации"}</button>
    </div>
    {busy && <div role="status" aria-live="polite" className="space-y-1"><p className="text-sm text-slate-700">Обработени обяви: {progress.toLocaleString("bg-BG")} / 388</p><progress className="w-full" max={388} value={progress} /></div>}
    {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">Импортът е прекъснат: {error} Записаните партиди се запазват; продължаването е безопасно.</p>}
    {preview && <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4" role="status">
      <h3 className="font-medium text-slate-900">Предварителен преглед — без запис в базата</h3>
      <p className="text-sm text-slate-700">Локална база: {preview.status?.database === "postgres" ? "потвърдена" : "непотвърдена"} · миграции: {String(preview.status?.migrations ?? "—")}</p>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{[["Обяви", previewTotals?.listings], ["Категории", previewTotals?.categories], ["Наеми", previewTotals?.rentals], ["Продажби", previewTotals?.sales], ["Редове спецификации", previewTotals?.specificationRows], ["Изображения", previewTotals?.images], ["PDF връзки", previewTotals?.documents], ["Неразрешени", preview.unresolved]].map(([label, value]) => <div key={String(label)} className="rounded border border-blue-100 bg-white p-3"><dt className="text-slate-600">{label}</dt><dd className="mt-1 text-lg font-semibold text-slate-900">{Number(value ?? 0).toLocaleString("bg-BG")}</dd></div>)}</dl>
      <p className="text-sm text-slate-600">Източникът и всички записи се преглеждат като исторически данни; публикация не се извършва.</p>
    </div>}
    {result && <div role="status" className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div><h3 className="font-semibold text-slate-900">Резултат от пълния M09 импорт</h3>
        <p className="mt-1 text-sm text-slate-600">Локална база: {status?.database === "postgres" ? "потвърдена" : "непотвърдена"} · миграции: {String(status?.migrations ?? "—")} · прогрес: {Number(result.progress?.current ?? progress)} / 388 · съдържанието е чернова.</p></div>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{[["Нови обяви", result.imported], ["Вече импортирани", result.already_imported], ["Категории", result.categories], ["Дефиниции", result.definitions], ["Стойности спецификации", result.specifications], ["Изображения", result.images], ["PDF асоциации", result.documents], ["Неразрешени данни", result.unresolved], ["Неуспешни записи", failures.length], ["Неуспешни медии", mediaFailures.length]].map(([label, value]) => <div key={String(label)} className="rounded border border-slate-200 bg-white p-3"><dt className="text-slate-600">{label}</dt><dd className="mt-1 text-lg font-semibold text-slate-900">{Number(value ?? 0).toLocaleString("bg-BG")}</dd></div>)}</dl>
      {(failures.length > 0 || mediaFailures.length > 0) && <details className="rounded border border-amber-300 bg-white p-3"><summary className="cursor-pointer font-medium">Преглед на неуспехите ({failures.length + mediaFailures.length})</summary><ul className="mt-3 space-y-2 text-sm">{[...failures.map((item): Payload => ({ ...item, scope: "Запис" })), ...mediaFailures.map((item): Payload => ({ ...item, scope: `${item.kind ?? "Медия"} ${item.media ?? ""}` }))].map((item, index) => <li key={`${item.listing}-${index}`}><strong>{item.scope}: {item.listing}</strong> — {item.error}</li>)}</ul></details>}
      <p className="text-sm text-slate-600">Обработени резултати в тази сесия: {outcomes.length.toLocaleString("bg-BG")}. Налични са административните прегледи за категории, машини и документи.</p>
    </div>}
    {recoveryResult && <div role="status" className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
      <div><h3 className="font-semibold text-emerald-950">Финализиране на M09 медии и спецификации</h3>
        <p className="mt-1 text-sm text-emerald-900">Локална база: {recoveryResult.runtime?.database === "postgres" ? "потвърдена" : "непотвърдена"} · миграции: {String(recoveryResult.runtime?.migrations ?? "—")}. Досиетата не са презаписвани.</p></div>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{[
        ["Липсващи медийни връзки", recoveryResult.recovery?.missingBefore], ["Възстановени медии", recoveryResult.recovery?.recovered],
        ["Неуспешни медии", recoveryResult.recovery?.failed], ["Подредени галерии", recoveryResult.recovery?.reordered?.length],
        ["Запазени нерешени spec редове", recoveryResult.specifications?.preservedUnresolved],
        ["Без нормализация/дефиниция", recoveryResult.specifications?.unresolvedByReason?.normalization_unavailable],
        ["Неподдържан тип", recoveryResult.specifications?.unresolvedByReason?.unsupported_value_type],
        ["Без типизирана стойност", recoveryResult.specifications?.unresolvedByReason?.typed_value_unavailable],
      ].map(([label, value]) => <div key={String(label)} className="rounded border border-emerald-100 bg-white p-3"><dt className="text-slate-600">{label}</dt><dd className="mt-1 text-lg font-semibold text-slate-900">{Number(value ?? 0).toLocaleString("bg-BG")}</dd></div>)}</dl>
      <div className="space-y-1 text-sm text-slate-700">
        <p>Изображения в източника: {Number(recoveryResult.sourceMedia?.imageReferences ?? 0).toLocaleString("bg-BG")} препратки, {Number(recoveryResult.sourceMedia?.distinctImageListingAssetPairs ?? 0).toLocaleString("bg-BG")} различни връзки обява–файл, {Number(recoveryResult.sourceMedia?.duplicateImageReferencesWithinListing ?? 0).toLocaleString("bg-BG")} повторения в рамките на обява и {Number(recoveryResult.sourceMedia?.uniqueImageAssets ?? 0).toLocaleString("bg-BG")} уникални файла.</p>
        <p>PDF: {Number(recoveryResult.sourceMedia?.pdfReferences ?? 0).toLocaleString("bg-BG")} препратки към {Number(recoveryResult.sourceMedia?.distinctPdfListingAssetPairs ?? 0).toLocaleString("bg-BG")} различни връзки обява–документ и {Number(recoveryResult.sourceMedia?.uniquePdfAssets ?? 0).toLocaleString("bg-BG")} уникални документа.</p>
      </div>
      {(recoveryResult.recovery?.failed > 0 || recoveryResult.recovery?.orderFailures?.length > 0) && <details className="rounded border border-amber-300 bg-white p-3"><summary className="cursor-pointer font-medium">Преглед на нерешените медии</summary><ul className="mt-3 space-y-2 text-sm">{[...(recoveryResult.recovery?.outcomes ?? []).filter((item: Payload) => item.result === "failed"), ...(recoveryResult.recovery?.orderFailures ?? [])].map((item: Payload, index: number) => <li key={String(index)}>{String(item.kind ?? "Галерия")} · {String(item.media ?? item.machine ?? "")} — {item.sourceOrderedImages != null ? `източник: ${String(item.sourceOrderedImages)}, галерия: ${String(item.activeGalleryLinks)}; ` : ""}{String(item.error ?? "Грешка при подреждане")}</li>)}</ul></details>}
    </div>}
  </section>;
}
