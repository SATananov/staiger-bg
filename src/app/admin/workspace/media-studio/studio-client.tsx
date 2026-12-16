"use client";

/* eslint @next/next/no-img-element: off -- same-origin authorized routes stream private originals and derivatives. */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./studio.module.css";
import { DEFAULT_BRANDING_SETTINGS, type BrandingSettings } from "@/services/media/branding-settings";
import { getLiveLogoStyle, getRendererCanvasDimensions } from "./live-preview";
import { DossierNavigationGuard } from "../machines/dossier-navigation-guard";

type Props = {
  machineId: string;
  sourceId: string;
  machineLabel: string;
  catalogNumber: string;
  sourceName: string;
  sourceDimensions: string;
  sourceWidth: number | null;
  sourceHeight: number | null;
  photos: Array<{ id: string; label: string; thumbnailUrl: string }>;
  sourceUrl: string;
  returnTo: string;
  requiresConfirmation: boolean;
  existingVariants: Array<{
    id: string;
    settings: { logo_width_percent: number; opacity_percent: number; margin_percent: number } | null;
    dimensions: string;
    createdAt: string;
    reviewStatus: string;
    previewUrl: string;
  }>;
  existingVariantsUnavailable: boolean;
};

const errorText: Record<string, string> = {
  confirmation_required: "Потвърдете, че сте прегледали тази неопределена снимка и тя не е чертеж, документ, табелка или диагностично доказателство.",
  excluded: "Този файл не е допустим за брандиране.",
  invalid_settings: "Настройките са извън разрешените граници.",
  source_not_eligible: "Избраната снимка вече не отговаря на условията за обработка.",
  variant_limit: "За този оригинал вече има три частни брандирани версии.",
  save_incomplete: "Версията не беше потвърдена в хранилището. Оригиналът е запазен; опитайте отново.",
  saved_version_unavailable: "Вече запазената версия липсва или е повредена в хранилището. Проверете връзката или поискайте възстановяване; оригиналът не е променен.",
  save_unavailable: "Записът временно не е достъпен. Оригиналът не е променен.",
  preview_failed: "Прегледът не беше създаден. Оригиналът не е променен.",
  not_found: "Снимката не е достъпна за тази роля или досие.",
  unavailable: "Оригиналът временно не е достъпен.",
};

export function MediaStudioClient(props: Props) {
  const router = useRouter();
  const [settings, setSettings] = useState<BrandingSettings>({ ...DEFAULT_BRANDING_SETTINGS });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<"temporary" | "saved" | null>(null);
  const [selectedExistingId, setSelectedExistingId] = useState<string>("");
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [confirmUnclassified, setConfirmUnclassified] = useState(false);
  const [busy, setBusy] = useState<"preview" | "save" | null>(null);
  const [message, setMessage] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [rememberSettings, setRememberSettings] = useState(false);
  const [preferenceReady, setPreferenceReady] = useState(false);
  const [viewerImage, setViewerImage] = useState<"source" | "result" | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [sourceRatio, setSourceRatio] = useState(props.sourceWidth && props.sourceHeight ? props.sourceWidth / props.sourceHeight : 4 / 3);
  const [renderCanvas, setRenderCanvas] = useState(() => getRendererCanvasDimensions(props.sourceWidth ?? 1, props.sourceHeight ?? 1));
  const [expanded, setExpanded] = useState(false);
  const thumbnailStrip = useRef<HTMLDivElement>(null);
  const viewerDialog = useRef<HTMLDialogElement>(null);
  const previewRevision = useRef(0);
  const activePreview = useRef<AbortController | null>(null);
  const saveInFlight = useRef(false);
  const mounted = useRef(true);
  const sourceDimensionsPx = useRef({ width: props.sourceWidth ?? 1, height: props.sourceHeight ?? 1 });
  const dirty = useMemo(() => previewKind === "temporary" || settingsDirty || confirmUnclassified, [previewKind, settingsDirty, confirmUnclassified]);
  const photoIndex = props.photos.findIndex((photo) => photo.id === props.sourceId);

  useEffect(() => {
    const strip = thumbnailStrip.current;
    const current = strip?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (!strip || !current) return;
    const outer = strip.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    if (inner.left < outer.left) strip.scrollLeft -= outer.left - inner.left;
    else if (inner.right > outer.right) strip.scrollLeft += inner.right - outer.right;
  }, [props.sourceId, expanded]);

  function recordSourceDimensions(image: HTMLImageElement) {
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      sourceDimensionsPx.current = { width: image.naturalWidth, height: image.naturalHeight };
      setSourceRatio(image.naturalWidth / image.naturalHeight);
      setRenderCanvas(getRendererCanvasDimensions(image.naturalWidth, image.naturalHeight));
    }
  }

  function navigatePhoto(id: string) {
    if (saveInFlight.current) return;
    if (id === props.sourceId) return;
    if (dirty && !window.confirm("Имате незапазени настройки. Да смените снимката и да ги отхвърлите?")) return;
    if (dirty) discardCurrentChanges();
    router.push(`/admin/workspace/media-studio?machineId=${encodeURIComponent(props.machineId)}&assetId=${encodeURIComponent(id)}`);
  }

  const liveLogoStyle = getLiveLogoStyle(settings, renderCanvas);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; activePreview.current?.abort(); };
  }, []);

  useEffect(() => {
    const dialog = viewerDialog.current;
    if (viewerImage && dialog && !dialog.open) dialog.showModal();
    else if (!viewerImage && dialog?.open) dialog.close();
  }, [viewerImage]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem("staiger-media-studio-branding-v1");
        if (saved) {
          const value = JSON.parse(saved) as Partial<BrandingSettings>;
          if (Number.isInteger(value.logoWidthPercent) && value.logoWidthPercent! >= 8 && value.logoWidthPercent! <= 24
            && Number.isInteger(value.opacityPercent) && value.opacityPercent! >= 30 && value.opacityPercent! <= 90
            && Number.isInteger(value.marginPercent) && value.marginPercent! >= 1 && value.marginPercent! <= 8) {
            setSettings({ logoWidthPercent: value.logoWidthPercent!, opacityPercent: value.opacityPercent!, marginPercent: value.marginPercent! });
            setRememberSettings(true);
          }
        }
      } catch { /* Local preference is optional and is never trusted as server input. */ }
      setPreferenceReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!preferenceReady) return;
    try {
      if (rememberSettings) window.localStorage.setItem("staiger-media-studio-branding-v1", JSON.stringify(settings));
      else window.localStorage.removeItem("staiger-media-studio-branding-v1");
    } catch { /* Local preference is optional. */ }
  }, [preferenceReady, rememberSettings, settings]);

  useEffect(() => {
    if (!previewUrl?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function changeSetting(key: keyof BrandingSettings, value: number) {
    if (saveInFlight.current) return;
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy((current) => current === "preview" ? null : current);
    setSettings((current) => ({ ...current, [key]: value }));
    setSettingsDirty(true);
    setPreviewUrl(null);
    setPreviewKind(null);
    setSelectedExistingId("");
    setMessage("");
    setSavedNotice("");
  }

  async function submit(action: "preview" | "save") {
    if (saveInFlight.current) return;
    if (action === "preview" || action === "save") {
      if (action === "save") previewRevision.current += 1;
      activePreview.current?.abort();
      activePreview.current = null;
    }
    if (action === "save") saveInFlight.current = true;
    const revision = action === "preview" ? ++previewRevision.current : previewRevision.current;
    const controller = action === "preview" ? new AbortController() : null;
    if (action === "preview") activePreview.current = controller;
    setBusy(action);
    setMessage("");
    setSavedNotice("");
    try {
      const response = await fetch(`/api/admin/media-studio/${action}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: action === "preview" ? "image/webp" : "application/json" },
        signal: controller?.signal,
        body: JSON.stringify({ machineId: props.machineId, sourceId: props.sourceId, settings, confirmUnclassified }),
      });
      if (!response.ok) {
        let code = "save_unavailable";
        try { const body = await response.json() as { error?: string }; code = body.error ?? code; } catch { code = "save_unavailable"; }
        if (mounted.current && (action !== "preview" || revision === previewRevision.current)) setMessage(errorText[code] ?? errorText.save_unavailable!);
        return;
      }
      if (action === "preview") {
        const type = response.headers.get("content-type")?.split(";")[0]?.toLowerCase();
        if (type !== "image/webp") { if (mounted.current && revision === previewRevision.current) setMessage(errorText.preview_failed!); return; }
        const nextUrl = URL.createObjectURL(await response.blob());
        if (!mounted.current || revision !== previewRevision.current) { URL.revokeObjectURL(nextUrl); return; }
        setPreviewUrl(nextUrl);
        setPreviewKind("temporary");
        return;
      }
      const result = await response.json() as { previewUrl?: string; derivativeId?: string; published?: boolean; idempotent?: boolean };
      if (!mounted.current) return;
      if (!result.previewUrl || !result.derivativeId) { setMessage(errorText.save_unavailable!); return; }
      setPreviewUrl(result.previewUrl);
      setPreviewKind("saved");
      setSelectedExistingId(result.derivativeId);
      setSettingsDirty(false);
      setConfirmUnclassified(false);
      setSavedNotice(result.idempotent ? "Същата брандирана версия вече е запазена за преглед." : "Брандираната версия е запазена като частна чернова. Тя не е публикувана.");
      router.refresh();
    } catch {
      if (mounted.current && !(controller?.signal.aborted)) setMessage(action === "preview" ? errorText.preview_failed! : errorText.save_unavailable!);
    } finally {
      if (action === "save") saveInFlight.current = false;
      if (mounted.current && (action !== "preview" || revision === previewRevision.current)) setBusy(null);
      if (activePreview.current === controller) activePreview.current = null;
    }
  }

  function cancel() {
    if (saveInFlight.current) return;
    if (dirty && !window.confirm("Имате незапазени настройки или преглед. Да напуснете ли студиото?")) return;
    if (dirty) discardCurrentChanges();
    router.push(props.returnTo);
  }

  function discardCurrentChanges() {
    if (saveInFlight.current) return;
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy((current) => current === "preview" ? null : current);
    setSettings({ ...DEFAULT_BRANDING_SETTINGS });
    setSettingsDirty(false);
    setConfirmUnclassified(false);
    setPreviewUrl(null);
    setPreviewKind(null);
    setSelectedExistingId("");
    setMessage("");
    setSavedNotice("");
  }

  function selectExistingVariant(id: string) {
    if (saveInFlight.current || id === selectedExistingId) return;
    if (dirty && !window.confirm("Имате незапазени настройки или преглед. Да отхвърлите промените и да отворите запазената версия?")) return;
    if (dirty) discardCurrentChanges();
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy((current) => current === "preview" ? null : current);
    setSelectedExistingId(id);
    setMessage("");
    setSavedNotice("");
    if (!id) {
      setPreviewUrl(null);
      setPreviewKind(null);
      setSettingsDirty(false);
      setSettings({ ...DEFAULT_BRANDING_SETTINGS });
      return;
    }
    const selected = props.existingVariants.find((variant) => variant.id === id);
    if (!selected) return;
    if (selected.settings) setSettings({
      logoWidthPercent: selected.settings.logo_width_percent,
      opacityPercent: selected.settings.opacity_percent,
      marginPercent: selected.settings.margin_percent,
    });
    setSettingsDirty(false);
    setPreviewUrl(selected.previewUrl);
    setPreviewKind("saved");
  }

  function existingVariantLabel(variant: Props["existingVariants"][number], index: number): string {
    const settingsLabel = variant.settings
      ? `Лого ${variant.settings.logo_width_percent}% · Плътност ${variant.settings.opacity_percent}% · Отстъп ${variant.settings.margin_percent}%`
      : variant.dimensions;
    return `Версия ${props.existingVariants.length - index} · ${settingsLabel}`;
  }

  return <section data-expanded={expanded} className={styles.studio} aria-labelledby="media-studio-title">
    <DossierNavigationGuard externalDirty={dirty || busy === "save"} externalLocked={busy === "save"} authoritative />
    <div className={styles.identity}>
      <div><span>ИЗБРАН КАДЪР</span><strong>{photoIndex >= 0 ? `Снимка ${photoIndex + 1} от ${props.photos.length}` : "Снимка извън текущия списък"} · {props.sourceDimensions}</strong></div>
      <button type="button" className={styles.secondary} aria-pressed={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? "Покажи менюто" : "Разшири работното пространство"}</button>
    </div>
    <div className={styles.editor}>
    <form className={styles.settings} onSubmit={(event) => event.preventDefault()}>
      <h2 id="media-studio-title">Настройки на фирменото лого</h2>
      <p className={styles.hint}>Оригиналът остава непроменен. Брандирането запазва фона и пропорциите.</p>
    {props.requiresConfirmation && <label className={`${styles.confirm} ${confirmUnclassified ? styles.confirmed : ""}`}><input type="checkbox" disabled={busy === "save"} checked={confirmUnclassified} onChange={(event) => { if (saveInFlight.current) return; previewRevision.current += 1; activePreview.current?.abort(); activePreview.current = null; setBusy((current) => current === "preview" ? null : current); setConfirmUnclassified(event.target.checked); setPreviewUrl(null); setPreviewKind(null); setMessage(""); }} />Прегледах снимката. Това е машинна фотография, а не технически чертеж, документ, идентификационна табелка или диагностично доказателство.</label>}
      <label className={styles.control}>Ширина на логото <output>{settings.logoWidthPercent}%</output><input disabled={busy === "save"} type="range" min={8} max={24} step={1} value={settings.logoWidthPercent} onChange={(event) => changeSetting("logoWidthPercent", Number(event.target.value))} /></label>
      <label className={styles.control}>Плътност <output>{settings.opacityPercent}%</output><input disabled={busy === "save"} type="range" min={30} max={90} step={5} value={settings.opacityPercent} onChange={(event) => changeSetting("opacityPercent", Number(event.target.value))} /></label>
      <label className={styles.control}>Отстъп от ръба <output>{settings.marginPercent}%</output><input disabled={busy === "save"} type="range" min={1} max={8} step={1} value={settings.marginPercent} onChange={(event) => changeSetting("marginPercent", Number(event.target.value))} /></label>
      <p className={styles.hint}>Позиция: горе вдясно · пълноцветно прозрачно графично лого · запазени пропорции</p>
      <label className={styles.remember}><input type="checkbox" disabled={busy === "save"} checked={rememberSettings} onChange={(event) => { if (!saveInFlight.current) setRememberSettings(event.target.checked); }} />Запомни настройките на това устройство</label>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy !== null || (props.requiresConfirmation && !confirmUnclassified)} onClick={() => void submit("preview")}>{busy === "preview" ? "Създава се преглед…" : "Създай преглед"}</button>
        <button type="button" className={styles.secondary} disabled={busy !== null || (props.requiresConfirmation && !confirmUnclassified)} onClick={() => void submit("save")}>{busy === "save" ? "Записва се…" : "Запази брандираната версия"}</button>
        <button type="button" className={styles.secondary} disabled={busy !== null} onClick={discardCurrentChanges}>Възстанови настройките</button>
        <button type="button" className={styles.cancel} disabled={busy !== null} onClick={cancel}>Откажи</button>
      </div>
    </form>
    <div className={styles.workspace} aria-label="Работно пространство за обработка на снимка">
      <nav className={styles.photoStrip} aria-label="Снимки на машината"><button type="button" className={styles.secondary} disabled={busy === "save" || photoIndex <= 0} onClick={() => { if (photoIndex > 0) navigatePhoto(props.photos[photoIndex - 1]!.id); }}>Предишна</button><div ref={thumbnailStrip} className={styles.thumbnailStrip}>{props.photos.map((photo, index) => <button type="button" key={photo.id} disabled={busy === "save"} className={photo.id === props.sourceId ? styles.photoSelected : styles.photoThumb} aria-current={photo.id === props.sourceId ? "true" : undefined} aria-label={`Отвори снимка ${index + 1}: ${photo.label}`} onClick={() => navigatePhoto(photo.id)}><img src={photo.thumbnailUrl} alt="" /><span>{index + 1}</span></button>)}</div><button type="button" className={styles.secondary} disabled={busy === "save" || photoIndex < 0 || photoIndex >= props.photos.length - 1} onClick={() => { if (photoIndex >= 0 && photoIndex < props.photos.length - 1) navigatePhoto(props.photos[photoIndex + 1]!.id); }}>Следваща</button></nav>
      <figure><figcaption>ORIGINAL · {props.sourceDimensions}</figcaption><div className={styles.imageFrame}><img onLoad={(event) => recordSourceDimensions(event.currentTarget)} src={props.sourceUrl} alt={`${props.machineLabel} — оригинална снимка`} /></div><button type="button" className={styles.secondary} onClick={() => { setViewerZoom(1); setViewerImage("source"); }}>Увеличи оригинала</button><details><summary>Технически данни на оригинала</summary><p>{props.sourceName}</p><p>Файлът е частен и не се променя от обработката.</p></details></figure>
      <figure><figcaption>{previewKind === "saved" ? "BRANDED · ЗАПАЗЕНА ЧАСТНА ЧЕРНОВА" : previewKind === "temporary" ? "BRANDED · СЪРВЪРЕН ПРЕГЛЕД" : "BRANDED · ЖИВ ПРЕГЛЕД"}</figcaption><div className={styles.imageFrame}>{previewUrl ? <img src={previewUrl} alt={`${props.machineLabel} — потвърден сървърен резултат`} /> : <div className={styles.liveCanvas} style={{ aspectRatio: sourceRatio, width: `min(100%, ${100 * sourceRatio}cqh)` }}><img className={styles.liveOriginal} onLoad={(event) => recordSourceDimensions(event.currentTarget)} src={props.sourceUrl} alt={`${props.machineLabel} — жив преглед върху оригинала`} /><img className={styles.liveLogo} src="/images/brand/logo-vector.svg" alt="" aria-hidden="true" style={liveLogoStyle} /></div>}</div><button type="button" className={styles.secondary} onClick={() => { setViewerZoom(1); setViewerImage("result"); }}>Увеличи брандирания резултат</button><p className={styles.hint}>{previewKind === "saved" ? "Версията е частна и чака отделно одобрение." : previewKind === "temporary" ? "Сървърно изобразяване от оригинала. Временно, без запис." : "Интерактивен локален преглед. Запазването изобразява отново с авторитетния сървърен рендерер."}</p></figure>

    </div>
    </div>
    {message && <p className={styles.error} role="alert">{message}</p>}
    {savedNotice && <p className={styles.success} role="status">{savedNotice}</p>}
    <div className={styles.savedVersions}>
      <label className={styles.savedVersionsLabel} htmlFor="saved-branding-version">Запазени брандирани версии</label>
      <select id="saved-branding-version" className={styles.savedVersionsSelect} value={selectedExistingId} onChange={(event) => selectExistingVariant(event.target.value)} disabled={busy === "save" || props.existingVariantsUnavailable || props.existingVariants.length === 0}>
        <option value="">{props.existingVariants.length ? "Изберете запазена версия…" : "Няма запазени версии за тази снимка"}</option>
        {props.existingVariants.map((variant, index) => <option value={variant.id} key={variant.id}>{existingVariantLabel(variant, index)}</option>)}
      </select>
      <div className={styles.variantStrip} aria-label="Визуални запазени версии">{props.existingVariants.map((variant, index) => <button type="button" key={variant.id} disabled={busy === "save"} className={selectedExistingId === variant.id ? styles.variantSelected : styles.variantCard} aria-pressed={selectedExistingId === variant.id} onClick={() => selectExistingVariant(variant.id)}><img src={variant.previewUrl} alt="" /><span>BRANDED {index + 1}</span><small>{variant.reviewStatus} · {variant.dimensions}</small></button>)}</div>
      {props.existingVariantsUnavailable && <p className={styles.hint}>Списъкът със запазени версии временно не е достъпен.</p>}
    </div>
    <dialog ref={viewerDialog} className={styles.viewer} aria-label="Увеличен изглед на снимка" onCancel={(event) => { event.preventDefault(); setViewerImage(null); }}>
      <div className={styles.viewerActions}><button type="button" className={styles.secondary} onClick={() => setViewerZoom((zoom) => Math.max(1, zoom - .25))} disabled={viewerZoom <= 1}>−</button><span aria-live="polite">{Math.round(viewerZoom * 100)}%</span><button type="button" className={styles.secondary} onClick={() => setViewerZoom((zoom) => Math.min(3, zoom + .25))} disabled={viewerZoom >= 3}>+</button><button type="button" className={styles.secondary} onClick={() => setViewerZoom(1)}>По размер</button><button type="button" className={styles.primary} onClick={() => setViewerImage(null)}>Затвори</button></div>
      {viewerImage && <div className={styles.viewerViewport}><div className={styles.viewerStage} style={{ aspectRatio: sourceRatio, width: `min(${viewerZoom * 100}%, ${viewerZoom * 100 * sourceRatio}cqh)` }}><img onLoad={(event) => { if (viewerImage === "source" || !previewUrl) recordSourceDimensions(event.currentTarget); }} src={viewerImage === "source" || !previewUrl ? props.sourceUrl : previewUrl} alt={viewerImage === "source" ? "Оригинална снимка" : "Брандиран резултат"} />{viewerImage === "result" && !previewUrl && <img className={styles.liveLogo} src="/images/brand/logo-vector.svg" alt="" aria-hidden="true" style={liveLogoStyle} />}</div></div>}
    </dialog>
  </section>;
}
