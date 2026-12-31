"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {confirmAction} from "@/lib/admin/confirm-action";

/* eslint @next/next/no-img-element: off -- same-origin authorized routes stream private originals and derivatives. */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./studio.module.css";
import { MaskEditor } from "./mask-editor";
import { DEFAULT_BRANDING_SETTINGS, type BrandingSettings } from "@/services/media/branding-settings";
import { isStudioAiMode, type StudioAiMode } from "@/services/media/studio-ai-modes";
import { DEFAULT_STUDIO_SETTINGS, STUDIO_POSITIONS, validateStudioRenderSettings, type StudioRenderSettings } from "@/services/media/studio-preview-settings";
import { STUDIO_PREFERENCE_KEY, STUDIO_SWATCHES, parseStudioPreference, canAutoRefreshStudio, variantReviewLabel } from "./studio-ux";
import { getLiveLogoStyle, getRendererCanvasDimensions } from "./live-preview";
import { DraggableLogo } from "./draggable-logo";
import { validateBrandingSettings } from "@/services/media/branding-settings";
import { DossierNavigationGuard } from "../machines/dossier-navigation-guard";

type Props = {
  machineId: string;
  sourceId: string;
  initialMode: "branded" | "studio";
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
    settings: { logo_width_percent: number; opacity_percent: number; margin_percent: number; logo_x_percent?: number; logo_y_percent?: number } | null;
    dimensions: string;
    createdAt: string;
    reviewStatus: string;
    previewUrl: string;
  }>;
  existingVariantsUnavailable: boolean;
  studioPersistenceReady:boolean;
  studioVersions:Array<{id:string;aiMode:string;preset:string;manualMask:boolean;createdAt:string}>;
};

const errorText: Record<string, string> = {
  request_denied: "Заявката е отказана. Презаредете страницата и опитайте отново.",
  invalid_request: "Невалидна заявка за обработка.",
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
  studio_unavailable: "Студийната обработка още не е конфигурирана. Можете да използвате брандирането.",
  studio_memory_pressure: "Недостатъчно свободна памет за студийна обработка. Брандирането остава достъпно.",
  studio_busy: "Друга студийна обработка е в ход. Опитайте след нейното приключване.",
  studio_timeout: "Студийната обработка надхвърли разрешеното време.",
  studio_cancelled: "Студийният преглед е отменен.",
  studio_mask_expired: "Временната маска изтече или сървърът беше рестартиран. Създайте нов преглед.",
  image_unsupported: "Изображението не може да бъде обработено в студиото.",
  studio_editor_invalid: "Ръчната маска е невалидна. Корекциите остават в текущата сесия.",
  studio_editor_size: "Снимката надхвърля ограниченията на редактора.",
  studio_persistence_disabled: "Записването на студийни версии не е активирано.",
  studio_preview_changed: "Прегледът вече не съвпада. Обновете го и потвърдете резултата отново.",
  studio_save_unavailable: "Студийната версия не е достъпна за запис или отваряне. Оригиналът е запазен.",
  studio_version_limit: "Достигнат е лимитът от 10 студийни версии за оригинала, включително незавършени операции.",
  studio_failed: "Студийният преглед не беше създаден. Оригиналът е непроменен.",
};

export function MediaStudioClient(props: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"branded" | "studio">(props.initialMode);
  const [studioSettings, setStudioSettings] = useState<StudioRenderSettings>({ ...DEFAULT_STUDIO_SETTINGS });
  const [aiMode, setAiMode] = useState<StudioAiMode>("fast");
  const studioMaskToken = useRef("");
  const studioPreviewSha = useRef("");
  const modeTokens = useRef<Partial<Record<StudioAiMode, string>>>({});
  const editedMasks = useRef<Partial<Record<StudioAiMode, {token:string; encoded:string}>>>({});
  const [editor, setEditor] = useState<{token:string; requestBody:string; editedMask?:string} | null>(null);
  const [manualApplied,setManualApplied] = useState(false);
  const [previewSeconds, setPreviewSeconds] = useState<number | null>(null);
  const [previewStale, setPreviewStale] = useState(false);

  const autoRefreshTimer = useRef<number | null>(null);
  const [rememberStudio, setRememberStudio] = useState(false);
  const [studioPreferenceReady, setStudioPreferenceReady] = useState(false);
  const [maskReady, setMaskReady] = useState(false);
  const [maskReused, setMaskReused] = useState(false);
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
  const dirty = useMemo(() => previewKind === "temporary" || settingsDirty || (confirmUnclassified && previewKind !== "saved"), [previewKind, settingsDirty, confirmUnclassified]);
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

  function fittedFrameStyle() {
    return { aspectRatio: sourceRatio, width: `min(100%, ${sourceRatio * 580}px, ${sourceRatio * 42}vh)` };
  }

  function recordSourceDimensions(image: HTMLImageElement) {
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      sourceDimensionsPx.current = { width: image.naturalWidth, height: image.naturalHeight };
      setSourceRatio(image.naturalWidth / image.naturalHeight);
      setRenderCanvas(getRendererCanvasDimensions(image.naturalWidth, image.naturalHeight));
    }
  }

  async function navigatePhoto(id: string) {
    if (saveInFlight.current) return;
    if (id === props.sourceId) return;
    if (dirty && !await confirmAction("Имате незапазени настройки. Да смените снимката и да ги отхвърлите?")) return;
    if (dirty) discardCurrentChanges();
    router.push(`/admin/workspace/media-studio?machineId=${encodeURIComponent(props.machineId)}&assetId=${encodeURIComponent(id)}${mode === "studio" ? "&mode=studio" : ""}`);
  }

  const liveLogoStyle = getLiveLogoStyle(settings, renderCanvas);
  const activeSettings = mode === "studio" ? studioSettings : settings;

  function clearAutoRefresh() {
    if (autoRefreshTimer.current !== null) window.clearTimeout(autoRefreshTimer.current);
    autoRefreshTimer.current = null;
  }

  function invalidatePreview() {
    clearAutoRefresh();
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy(current => current === "preview" ? null : current);
    studioPreviewSha.current = "";
    setPreviewUrl(null);
    setPreviewKind(null);
    setSelectedExistingId("");
    setMessage("");
    setSavedNotice("");
    setMaskReused(false); setManualApplied(false);
    setPreviewSeconds(null); setPreviewStale(false);
  }

  function changeAiMode(next: StudioAiMode) {
    if (next === aiMode || busy !== null || saveInFlight.current) return;
    invalidatePreview();
    setAiMode(next);
    studioMaskToken.current = modeTokens.current[next] ?? "";
    setMaskReady(Boolean(studioMaskToken.current));
  }

  async function changeMode(next: "branded" | "studio") {
    if (next === mode || saveInFlight.current) return;
    if (dirty && !await confirmAction("Имате незапазен преглед или настройки. Да смените режима?")) return;
    if (dirty && mode === "branded") setSettings({ ...DEFAULT_BRANDING_SETTINGS });
    invalidatePreview();
    if (!rememberStudio) setStudioSettings({ ...DEFAULT_STUDIO_SETTINGS });
    setSettingsDirty(false);
    setConfirmUnclassified(false);
    setMode(next);
    studioMaskToken.current = ""; modeTokens.current = {}; editedMasks.current = {}; setManualApplied(false);
    setMaskReady(false);
  }

  function changeStudioSetting<K extends keyof StudioRenderSettings>(key: K, value: StudioRenderSettings[K]) {
    if (saveInFlight.current) return;
    clearAutoRefresh();
    previewRevision.current += 1;
    activePreview.current?.abort(); activePreview.current = null;
    setBusy(current => current === "preview" ? null : current);
    setMessage(""); setPreviewStale(Boolean(previewUrl));
    const next = { ...studioSettings, [key]: value };
    setStudioSettings(next);
    setSettingsDirty(true);
    if (canAutoRefreshStudio(studioMaskToken.current, props.requiresConfirmation, confirmUnclassified)) {
      autoRefreshTimer.current = window.setTimeout(() => {
        autoRefreshTimer.current = null;
        // Never start fresh inference from an automatic refresh.
        if (canAutoRefreshStudio(studioMaskToken.current, props.requiresConfirmation, confirmUnclassified)) void submit("preview", next);
      }, 500);
    }
  }

  function cancelPreview() {
    if (saveInFlight.current) return;
    invalidatePreview();
    setMessage("Прегледът е отменен.");
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; activePreview.current?.abort(); if (autoRefreshTimer.current !== null) window.clearTimeout(autoRefreshTimer.current); autoRefreshTimer.current = null; };
  }, []);

  useEffect(() => {
    const dialog = viewerDialog.current;
    if (viewerImage && dialog && !dialog.open) openFloatingDialog(dialog);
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
            setSettings(validateBrandingSettings(value));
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
    const frame = window.requestAnimationFrame(() => {
      try {
        const value = parseStudioPreference(window.localStorage.getItem(STUDIO_PREFERENCE_KEY));
        if (value) { setStudioSettings(value); setRememberStudio(true); }
      } catch { /* Optional local preference. */ }
      setStudioPreferenceReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!studioPreferenceReady) return;
    try {
      if (rememberStudio) window.localStorage.setItem(STUDIO_PREFERENCE_KEY, JSON.stringify(studioSettings));
      else window.localStorage.removeItem(STUDIO_PREFERENCE_KEY);
    } catch { /* Optional local preference. */ }
  }, [studioPreferenceReady, rememberStudio, studioSettings]);

  useEffect(() => {
    if (!previewUrl?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function moveLogo(x:number,y:number) {
    if (saveInFlight.current) return;
    invalidatePreview();
    setSettings(current=>({...current,logoXPercent:x,logoYPercent:y}));
    setSettingsDirty(true);
  }

  function changeSetting(key: "logoWidthPercent" | "opacityPercent" | "marginPercent", value: number) {
    if (saveInFlight.current) return;
    if (mode === "studio") { changeStudioSetting(key, value); return; }
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy((current) => current === "preview" ? null : current);
    setSettings((current) => ({ ...current, [key]: value }));
    setSettingsDirty(true);
    studioPreviewSha.current = "";
    setPreviewUrl(null);
    setPreviewKind(null);
    setSelectedExistingId("");
    setMessage("");
    setSavedNotice("");
  }

  function openMaskEditor() {
    const token = studioMaskToken.current;
    if (!token || busy !== null || !previewUrl || (props.requiresConfirmation && !confirmUnclassified)) return;
    clearAutoRefresh();
    const current = editedMasks.current[aiMode];
    setEditor({token, requestBody:JSON.stringify({machineId:props.machineId, sourceId:props.sourceId, settings:studioSettings, confirmUnclassified, maskToken:token, aiMode}), editedMask:current?.token === token ? current.encoded : undefined});
  }
  function applyMaskEdit(encoded:string|null) {
    if (!editor || editor.token !== studioMaskToken.current || busy !== null) return;
    if (encoded) editedMasks.current[aiMode] = {token:editor.token, encoded}; else delete editedMasks.current[aiMode];
    setEditor(null); setSettingsDirty(true); setPreviewStale(true); void submit("preview");
  }
  async function submit(action: "preview" | "save", studioOverride?: StudioRenderSettings) {
    clearAutoRefresh();
    if (saveInFlight.current) return;
    if (mode === "studio" && action === "save") {
      if (!props.studioPersistenceReady || busy !== null || previewKind !== "temporary" || previewStale || !studioMaskToken.current || !studioPreviewSha.current || (props.requiresConfirmation && !confirmUnclassified)) return;
      if (!await confirmAction("Проверих целия кадър, машината е автентична и желая да запазя частна студийна версия. Публикуване няма да се извърши.")) return;
    }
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
      const studioPreview = mode === "studio";
      const edit = studioPreview ? editedMasks.current[aiMode] : undefined;
      const editedMask = edit && edit.token === studioMaskToken.current ? edit.encoded : undefined;
      const response = await fetch(`/api/admin/media-studio/${studioPreview ? "studio-preview" : action}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: action === "preview" ? "image/webp" : "application/json", ...(editedMask ? {"X-Studio-Editor":"apply"} : {}), ...(studioPreview && action === "save" ? {"X-Studio-Persistence":"save"} : {}) },
        signal: controller?.signal,
        body: JSON.stringify({ machineId: props.machineId, sourceId: props.sourceId, settings: studioPreview ? (studioOverride ?? studioSettings) : settings, confirmUnclassified, ...(studioPreview ? { maskToken: studioMaskToken.current, aiMode, ...(editedMask ? {editedMask} : {}), ...(action === "save" ? {previewSha256:studioPreviewSha.current,confirmReview:true} : {}) } : {}) }),
      });
      if (!response.ok) {
        let code = studioPreview ? "studio_failed" : action === "preview" ? "preview_failed" : "save_unavailable";
        try { const body = await response.json() as { error?: string }; code = body.error ?? code; } catch { /* Keep action-specific fallback. */ }
        if (mounted.current && (action !== "preview" || revision === previewRevision.current)) {
          if (studioPreview && code === "studio_mask_expired") { studioMaskToken.current = ""; delete modeTokens.current[aiMode]; delete editedMasks.current[aiMode]; setManualApplied(false); setMaskReady(false); setPreviewStale(true); }
          setMessage(errorText[code] ?? (studioPreview ? errorText.studio_failed! : errorText.save_unavailable!));
        }
        return;
      }
      if (action === "preview") {
        const type = response.headers.get("content-type")?.split(";")[0]?.toLowerCase();
        if (type !== "image/webp") { if (mounted.current && revision === previewRevision.current) setMessage(errorText.preview_failed!); return; }
        const nextUrl = URL.createObjectURL(await response.blob());
        if (!mounted.current || revision !== previewRevision.current) { URL.revokeObjectURL(nextUrl); return; }
        if (studioPreview) {
          const token = response.headers.get("X-Studio-Mask-Token") ?? "";
          if (response.headers.get("X-Studio-AI-Mode") !== aiMode || !/^[0-9a-f]{64}$/.test(token)) { URL.revokeObjectURL(nextUrl); setMessage(errorText.studio_failed!); return; }
          if (response.headers.get("X-Studio-Manual-Mask") !== String(Boolean(editedMask))) { URL.revokeObjectURL(nextUrl); setMessage(errorText.studio_failed!); return; }
          const digest = response.headers.get("X-Studio-Output-Sha256") ?? "";
          if (!/^[0-9a-f]{64}$/.test(digest)) {URL.revokeObjectURL(nextUrl);setMessage(errorText.studio_failed!);return;}
          studioPreviewSha.current=digest;
          setSelectedExistingId("");
          setManualApplied(Boolean(editedMask));
          studioMaskToken.current = token;
          modeTokens.current[aiMode] = token;
          const elapsedHeader = response.headers.get("X-Studio-Elapsed-Ms");
          const elapsedMs = elapsedHeader === null ? NaN : Number(elapsedHeader);
          setPreviewSeconds(Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs / 1000 : null);
          setPreviewStale(false);
          setMaskReady(true);
          setMaskReused(response.headers.get("X-Studio-Mask-Reused") === "true");
        }
        setPreviewUrl(nextUrl);
        setPreviewKind("temporary");
        return;
      }
      const result = await response.json() as { previewUrl?: string; derivativeId?: string; published?: boolean; idempotent?: boolean };
      if (!mounted.current) return;
      if (!result.previewUrl || !result.derivativeId || (studioPreview && result.published !== false)) { setMessage(errorText.save_unavailable!); return; }
      setPreviewUrl(result.previewUrl);
      setPreviewKind("saved");
      setSelectedExistingId(result.derivativeId);
      setSettingsDirty(false);
      if (!studioPreview) setConfirmUnclassified(false);
      if (studioPreview) setSavedNotice(result.idempotent ? "Същата студийна версия вече е запазена." : "Студийната версия и маските са запазени като частна чернова. Не е публикувана.");
      else setSavedNotice(result.idempotent ? "Същата брандирана версия вече е запазена за преглед." : "Брандираната версия е запазена като частна чернова. Тя не е публикувана.");
      router.refresh();
    } catch {
      if (mounted.current && !(controller?.signal.aborted) && (action !== "preview" || revision === previewRevision.current)) setMessage(action === "preview" ? (mode === "studio" ? errorText.studio_failed! : errorText.preview_failed!) : errorText.save_unavailable!);
    } finally {
      if (action === "save") saveInFlight.current = false;
      if (mounted.current && (action !== "preview" || revision === previewRevision.current)) setBusy(null);
      if (activePreview.current === controller) activePreview.current = null;
    }
  }

  async function openStudioVersion(id:string) {
    if(!props.studioPersistenceReady||saveInFlight.current||busy!==null||!id||(props.requiresConfirmation&&!confirmUnclassified))return;
    if(dirty&&!await confirmAction("Да отхвърлите ли текущите настройки и да отворите запазената студийна версия?"))return;
    clearAutoRefresh();previewRevision.current+=1;activePreview.current?.abort();activePreview.current=null;
    saveInFlight.current=true;setBusy("save");setMessage("");setSavedNotice("");
    try {
      const response=await fetch("/api/admin/media-studio/studio-preview",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Studio-Persistence":"open"},body:JSON.stringify({machineId:props.machineId,sourceId:props.sourceId,derivativeId:id,settings:studioSettings,aiMode,confirmUnclassified})});
      if(!response.ok){const failure=await response.json() as {error?:string};if(mounted.current)setMessage(errorText[failure.error??""]??errorText.studio_save_unavailable!);return;}
      const result=await response.json() as {maskToken:string;aiMode:unknown;settings:unknown;editedMask:string|null;outputSha256:string;previewUrl:string;derivativeId:string;published:boolean};
      if(!mounted.current)return;
      if(!isStudioAiMode(result.aiMode)||!/^[0-9a-f]{64}$/.test(result.maskToken)||!/^[0-9a-f]{64}$/.test(result.outputSha256)||result.derivativeId!==id||result.published!==false||!result.previewUrl.startsWith("/api/admin/media/"))throw new Error("identity");
      const restoredSettings=validateStudioRenderSettings(result.settings);
      setAiMode(result.aiMode);setStudioSettings(restoredSettings);studioMaskToken.current=result.maskToken;studioPreviewSha.current=result.outputSha256;
      modeTokens.current={[result.aiMode]:result.maskToken};editedMasks.current=result.editedMask?{[result.aiMode]:{token:result.maskToken,encoded:result.editedMask}}:{};
      setMaskReady(true);setMaskReused(true);setManualApplied(Boolean(result.editedMask));setPreviewStale(false);setPreviewSeconds(null);
      setPreviewUrl(result.previewUrl);setPreviewKind("saved");setSelectedExistingId(id);setSettingsDirty(false);setSavedNotice("Запазената частна студийна версия е отворена. Маските са възстановени без нова AI обработка.");
    }catch{if(mounted.current)setMessage(errorText.studio_save_unavailable!);}
    finally{saveInFlight.current=false;if(mounted.current)setBusy(null);}
  }

  async function cancel() {
    if (saveInFlight.current) return;
    if (dirty && !await confirmAction("Имате незапазени настройки или преглед. Да напуснете ли студиото?")) return;
    if (dirty) discardCurrentChanges();
    router.push(props.returnTo);
  }

  function discardCurrentChanges() {
    if (saveInFlight.current) return;
    clearAutoRefresh();
    previewRevision.current += 1;
    activePreview.current?.abort();
    activePreview.current = null;
    setBusy((current) => current === "preview" ? null : current);
    if (mode === "branded") setSettings({ ...DEFAULT_BRANDING_SETTINGS });
    else setStudioSettings({ ...DEFAULT_STUDIO_SETTINGS });
    studioMaskToken.current = ""; modeTokens.current = {}; editedMasks.current = {}; setManualApplied(false); setMaskReady(false); setMaskReused(false);
    setPreviewSeconds(null); setPreviewStale(false);
    setSettingsDirty(false);
    setConfirmUnclassified(false);
    studioPreviewSha.current = "";
    setPreviewUrl(null);
    setPreviewKind(null);
    setSelectedExistingId("");
    setMessage("");
    setSavedNotice("");
  }

  async function selectExistingVariant(id: string) {
    if (saveInFlight.current || id === selectedExistingId) return;
    if (dirty && !await confirmAction("Имате незапазени настройки или преглед. Да отхвърлите промените и да отворите запазената версия?")) return;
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
      ...(selected.settings.logo_x_percent !== undefined && selected.settings.logo_y_percent !== undefined
        ? {logoXPercent:selected.settings.logo_x_percent,logoYPercent:selected.settings.logo_y_percent} : {}),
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
      <h2 id="media-studio-title">Обработка на снимка</h2>
      <div className={styles.modeTabs} role="group" aria-label="Режим на обработка">
        <button type="button" className={mode === "branded" ? styles.primary : styles.secondary} aria-pressed={mode === "branded"} disabled={busy !== null} onClick={() => changeMode("branded")}>Брандиране</button>
        <button type="button" className={mode === "studio" ? styles.primary : styles.secondary} aria-pressed={mode === "studio"} disabled={busy !== null} onClick={() => changeMode("studio")}>Студийна обработка</button>
      </div>
      <p className={styles.hint}>{mode === "studio" ? "Премахване на оригиналния фон. Само временен преглед, без запис в хранилището." : "Оригиналът остава непроменен. Брандирането запазва фона и пропорциите."}</p>
    {props.requiresConfirmation && <label className={`${styles.confirm} ${confirmUnclassified ? styles.confirmed : ""}`}><input type="checkbox" disabled={busy === "save"} checked={confirmUnclassified} onChange={(event) => { if (saveInFlight.current) return; clearAutoRefresh(); previewRevision.current += 1; activePreview.current?.abort(); activePreview.current = null; setBusy((current) => current === "preview" ? null : current); setConfirmUnclassified(event.target.checked); if (!event.target.checked) { studioMaskToken.current = ""; modeTokens.current = {}; editedMasks.current = {}; setManualApplied(false); setMaskReady(false); setMaskReused(false); } setPreviewUrl(null); setPreviewKind(null); setPreviewSeconds(null); setPreviewStale(false); setMessage(""); }} />Потвърждавам: снимка на машина, не чертеж, документ, табелка или диагностично доказателство.</label>}
      {mode === "studio" && <>
        <div className={styles.workflowIntro}>
          <strong>1. Избери фон</strong>
          <span>Оригиналът остава непроменен.</span>
        </div>
        {previewSeconds !== null && <p className={styles.hint}>Последен преглед: {previewSeconds.toFixed(1)} сек. (сървърна обработка)</p>}
        {previewStale && <p role="status" className={styles.hint}>Показан е предишният резултат. Новите настройки още не са потвърдени в прегледа.</p>}
        <fieldset className={styles.presetPicker}><legend>Студиен фон</legend>
          <div className={styles.presetGrid}>{STUDIO_SWATCHES.map(({ preset, label, background }) => <button type="button" key={preset} disabled={busy !== null || !studioPreferenceReady} aria-pressed={studioSettings.preset === preset} className={styles.presetOption} onClick={() => changeStudioSetting("preset", preset)}><span className={styles.presetSwatch} style={{ background }} aria-hidden="true"/><span>{label}</span></button>)}</div>
        </fieldset>
        <details className={styles.qualityDetails}>
          <summary>Допълнителни настройки</summary>
          <fieldset className={styles.enginePicker} disabled={busy !== null || !studioPreferenceReady}>
            <legend>Качество на отделяне</legend>
            {([{ value: "fast", label: "Стандартно", hint: "Подходящо за повечето снимки." }, { value: "precise", label: "По-прецизно", hint: "Опитай при сложни контури." }, { value: "hybrid", label: "Разширено", hint: "Експериментално. Провери внимателно контура." }] as const).map(item =>
              <label key={item.value}><input type="radio" name="studio-ai-mode" checked={aiMode === item.value} onChange={() => changeAiMode(item.value)} /><span><strong>{item.label}</strong><small>{item.hint}</small></span></label>
            )}
          </fieldset>
        </details>
        <div className={styles.workflowIntro}><strong>2. Лого по желание</strong></div>
        <label className={styles.remember}><input type="checkbox" checked={studioSettings.includeLogo} disabled={busy !== null || !studioPreferenceReady} onChange={event => changeStudioSetting("includeLogo", event.target.checked)} />Добави фирмено лого</label>
        {studioSettings.includeLogo && <div className={styles.positionPicker} role="group" aria-label="Позиция на логото">{STUDIO_POSITIONS.map((position, index) => <button type="button" key={position} className={position === studioSettings.position ? styles.primary : styles.secondary} disabled={busy !== null || !studioPreferenceReady} aria-pressed={position === studioSettings.position} aria-label={`${["Горе", "В средата", "Долу"][Math.floor(index / 3)]} — ${["вляво", "център", "вдясно"][index % 3]}`} onClick={() => changeStudioSetting("position", position)}>{["↖", "↑", "↗", "←", "•", "→", "↙", "↓", "↘"][index]}</button>)}</div>}
      </>}
      {(mode === "branded" || studioSettings.includeLogo) && <>
      <label className={styles.control}>Ширина на логото <output>{activeSettings.logoWidthPercent}%</output><input disabled={busy === "save" || (mode === "studio" && (busy === "preview" || !studioPreferenceReady))} type="range" min={8} max={24} step={1} value={activeSettings.logoWidthPercent} onChange={(event) => changeSetting("logoWidthPercent", Number(event.target.value))} /></label>
      <label className={styles.control}>Плътност <output>{activeSettings.opacityPercent}%</output><input disabled={busy === "save" || (mode === "studio" && (busy === "preview" || !studioPreferenceReady))} type="range" min={30} max={90} step={5} value={activeSettings.opacityPercent} onChange={(event) => changeSetting("opacityPercent", Number(event.target.value))} /></label>
      {mode === "studio" && <label className={styles.control}>Отстъп от ръба <output>{activeSettings.marginPercent}%</output><input disabled={busy === "save" || (mode === "studio" && (busy === "preview" || !studioPreferenceReady))} type="range" min={1} max={8} step={1} value={activeSettings.marginPercent} onChange={(event) => changeSetting("marginPercent", Number(event.target.value))} /></label>}
      </>}
      {mode === "branded" && <><p className={styles.hint}>Плъзнете логото върху живия преглед или го преместете със стрелките на клавиатурата.</p>
      {previewKind === "saved" && <button type="button" className={styles.secondary} disabled={busy !== null} onClick={()=>{invalidatePreview();setSettingsDirty(true);}}>Редактирай позицията</button>}
      <button type="button" className={styles.secondary} disabled={busy !== null} onClick={()=>moveLogo(100,0)}>Върни логото горе вдясно</button>
      <label className={styles.remember}><input type="checkbox" disabled={busy === "save"} checked={rememberSettings} onChange={(event) => { if (!saveInFlight.current) setRememberSettings(event.target.checked); }} />Запомни настройките на това устройство</label></>}
      {mode === "studio" && <label className={styles.remember}><input type="checkbox" disabled={!studioPreferenceReady || busy !== null} checked={rememberStudio} onChange={(event) => setRememberStudio(event.target.checked)} />Запомни студийните настройки на това устройство</label>}
      {mode === "studio" && <div className={styles.workflowIntro}><strong>3. Преглед и запис</strong><span>Провери контура преди запис.</span></div>}
      {message && <p className={styles.error} role="alert">{message}</p>}
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy !== null || (mode === "studio" && !studioPreferenceReady) || (props.requiresConfirmation && !confirmUnclassified)} onClick={() => void submit("preview")}>{busy === "preview" ? "Създава се преглед…" : mode === "studio" && maskReady ? "Обнови студийния преглед" : mode === "studio" ? "Създай студиен преглед" : "Създай преглед"}</button>
        {mode === "studio" && <button type="button" className={`${styles.secondary} ${styles.maskEditorOpen}`} disabled={!maskReady || !previewUrl || busy !== null || (props.requiresConfirmation && !confirmUnclassified)} onClick={openMaskEditor}>Коригирай контура</button>}
        {mode === "studio" && props.studioPersistenceReady && <button type="button" className={styles.secondary} disabled={busy!==null||previewKind!=="temporary"||previewStale||!maskReady||(props.requiresConfirmation&&!confirmUnclassified)} onClick={()=>void submit("save")}>{busy==="save"?"Записва се…":"Запази студийната версия"}</button>}
        {mode === "branded" && <button type="button" className={styles.secondary} disabled={busy !== null || (props.requiresConfirmation && !confirmUnclassified)} onClick={() => void submit("save")}>{busy === "save" ? "Записва се…" : "Запази брандираната версия"}</button>}
        {busy === "preview" && <button type="button" className={styles.cancel} onClick={cancelPreview}>Отмени прегледа</button>}
        {mode === "studio" && <p className={styles.hint}>{maskReady ? "При промяна на настройките прегледът се обновява автоматично, когато е възможно." : "Създай преглед, за да провериш отделянето от фона."} {props.studioPersistenceReady ? "Записът е частен; публикуването остава отделна операция." : "Запазването и публикуването на студийни снимки още не са достъпни."}</p>}
        <button type="button" className={styles.secondary} disabled={busy !== null} onClick={discardCurrentChanges}>Възстанови настройките</button>
        <button type="button" className={styles.cancel} disabled={busy !== null} onClick={cancel}>Откажи</button>
      </div>
    </form>
    <div className={styles.workspace} aria-busy={busy === "preview"} aria-label="Работно пространство за обработка на снимка">
      <nav className={styles.photoStrip} aria-label="Снимки на машината"><button type="button" className={styles.secondary} disabled={busy === "save" || photoIndex <= 0} onClick={() => { if (photoIndex > 0) navigatePhoto(props.photos[photoIndex - 1]!.id); }}>Предишна</button><div ref={thumbnailStrip} className={styles.thumbnailStrip}>{props.photos.map((photo, index) => <button type="button" key={photo.id} disabled={busy === "save"} className={photo.id === props.sourceId ? styles.photoSelected : styles.photoThumb} aria-current={photo.id === props.sourceId ? "true" : undefined} aria-label={`Отвори снимка ${index + 1}: ${photo.label}`} onClick={() => navigatePhoto(photo.id)}><img src={photo.thumbnailUrl} alt="" /><span>{index + 1}</span></button>)}</div><button type="button" className={styles.secondary} disabled={busy === "save" || photoIndex < 0 || photoIndex >= props.photos.length - 1} onClick={() => { if (photoIndex >= 0 && photoIndex < props.photos.length - 1) navigatePhoto(props.photos[photoIndex + 1]!.id); }}>Следваща</button></nav>
      <figure><figcaption>ОРИГИНАЛ · {props.sourceDimensions}</figcaption><div className={`${styles.imageFrame} ${styles.fittedFrame}`} style={fittedFrameStyle()}><img onLoad={(event) => recordSourceDimensions(event.currentTarget)} src={props.sourceUrl} alt={`${props.machineLabel} — оригинална снимка`} /></div><button data-admin-window-trigger={`media-viewer:${viewerImage??"source"}`} type="button" className={styles.secondary} onClick={() => { setViewerZoom(1); setViewerImage("source"); }}>Увеличи оригинала</button><details><summary>Технически данни на оригинала</summary><p>{props.sourceName}</p><p>Файлът е частен и не се променя от обработката.</p></details></figure>
      <figure><figcaption>{mode === "studio" ? (previewKind === "saved" ? "СТУДИЙНА СНИМКА · ЧАСТНА ЧЕРНОВА" : "СТУДИЙНА СНИМКА · ПРЕГЛЕД") : previewKind === "saved" ? "БРАНДИРАНА СНИМКА · ЧАСТНА ЧЕРНОВА" : previewKind === "temporary" ? "БРАНДИРАНА СНИМКА · СЪРВЪРЕН ПРЕГЛЕД" : "БРАНДИРАНА СНИМКА · ЖИВ ПРЕГЛЕД"}</figcaption><div className={`${styles.imageFrame} ${styles.fittedFrame}`} style={fittedFrameStyle()}>{previewUrl && (mode === "studio" || previewKind === "saved") ? <img src={previewUrl} alt={`${props.machineLabel} — потвърден сървърен резултат`} /> : mode === "studio" ? <div className={styles.placeholder} role="status">{busy === "preview" ? "Обработва се студийната снимка…" : "Изберете фон и създайте студиен преглед."}</div> : <div className={styles.liveCanvas} style={{ aspectRatio: sourceRatio, width: `min(100%, ${100 * sourceRatio}cqh)` }}><img className={styles.liveOriginal} onLoad={(event) => recordSourceDimensions(event.currentTarget)} src={props.sourceUrl} alt={`${props.machineLabel} — жив преглед върху оригинала`} /><DraggableLogo style={liveLogoStyle} x={settings.logoXPercent ?? 100} y={settings.logoYPercent ?? 0} disabled={busy !== null} onMove={moveLogo} /></div>}</div><button data-admin-window-trigger="media-viewer:result" type="button" className={styles.secondary} disabled={mode === "studio" && !previewUrl} onClick={() => { setViewerZoom(1); setViewerImage("result"); }}>Увеличи резултата</button><p className={styles.hint}>{mode === "studio" ? (previewKind === "saved" && !previewStale ? "Запазена частна студийна версия · без публикуване" : previewUrl ? (manualApplied ? "Временен резултат · ръчно коригирана маска · без запис" : maskReused ? "Временен резултат · повторно използвана маска · без запис" : "Временен резултат · нова маска · без запис") : "Оригиналната снимка остава непроменена.") : previewKind === "saved" ? "Версията е частна и чака отделно одобрение." : previewKind === "temporary" ? "Сървърно изобразяване от оригинала. Временно, без запис." : "Интерактивен локален преглед. Запазването изобразява отново с авторитетния сървърен рендерер."}</p></figure>

    </div>
    </div>
    {savedNotice && <p className={styles.success} role="status">{savedNotice}</p>}
    {mode === "branded" && <div className={styles.savedVersions}>
      <label className={styles.savedVersionsLabel} htmlFor="saved-branding-version">Запазени брандирани версии</label>
      <select id="saved-branding-version" className={styles.savedVersionsSelect} value={selectedExistingId} onChange={(event) => selectExistingVariant(event.target.value)} disabled={busy === "save" || props.existingVariantsUnavailable || props.existingVariants.length === 0}>
        <option value="">{props.existingVariants.length ? "Изберете запазена версия…" : "Няма запазени версии за тази снимка"}</option>
        {props.existingVariants.map((variant, index) => <option value={variant.id} key={variant.id}>{existingVariantLabel(variant, index)}</option>)}
      </select>
      <div className={styles.variantStrip} aria-label="Визуални запазени версии">{props.existingVariants.map((variant, index) => <button type="button" key={variant.id} disabled={busy === "save"} className={selectedExistingId === variant.id ? styles.variantSelected : styles.variantCard} aria-pressed={selectedExistingId === variant.id} onClick={() => selectExistingVariant(variant.id)}><img src={variant.previewUrl} alt="" /><span>Брандирана версия {index + 1}</span><small>{variantReviewLabel(variant.reviewStatus)} · {variant.dimensions}</small></button>)}</div>
      {props.existingVariantsUnavailable && <p className={styles.hint}>Списъкът със запазени версии временно не е достъпен.</p>}
    </div>}
    {mode === "studio" && props.studioPersistenceReady && <div className={styles.savedVersions}>
      <label className={styles.savedVersionsLabel} htmlFor="saved-studio-version">Запазени студийни версии</label>
      <select id="saved-studio-version" className={styles.savedVersionsSelect} value={selectedExistingId} onChange={event=>void openStudioVersion(event.target.value)} disabled={busy!==null||!studioPreferenceReady||(props.requiresConfirmation&&!confirmUnclassified)||props.studioVersions.length===0}>
        <option value="">{props.studioVersions.length?"Изберете частна студийна версия…":"Няма запазени студийни версии"}</option>
        {props.studioVersions.map((v,index)=><option value={v.id} key={v.id}>Версия {props.studioVersions.length-index} · {v.aiMode==="fast"?"Стандартно":v.aiMode==="precise"?"По-прецизно":"Разширено"} · {STUDIO_SWATCHES.find(s=>s.preset===v.preset)?.label??"Студиен фон"}{v.manualMask?" · ръчно коригирана":""}</option>)}
      </select>
      {props.requiresConfirmation&&!confirmUnclassified&&<p className={styles.hint}>Потвърдете, че оригиналът е машинна снимка, за да отворите версия.</p>}
    </div>}
    {editor && <MaskEditor sourceUrl={props.sourceUrl} requestBody={editor.requestBody} token={editor.token} aiMode={aiMode} editedMask={editor.editedMask} preset={studioSettings.preset} onClose={()=>setEditor(null)} onApply={applyMaskEdit}/>}
    <dialog data-admin-window-id={`media-viewer:${viewerImage??"source"}`} ref={viewerDialog} className={styles.viewer} aria-label="Увеличен изглед на снимка" onCancel={(event) => { event.preventDefault(); setViewerImage(null); }}>
      <div className={styles.viewerActions}><button type="button" className={styles.secondary} onClick={() => setViewerZoom((zoom) => Math.max(1, zoom - .25))} disabled={viewerZoom <= 1}>−</button><span aria-live="polite">{Math.round(viewerZoom * 100)}%</span><button type="button" className={styles.secondary} onClick={() => setViewerZoom((zoom) => Math.min(3, zoom + .25))} disabled={viewerZoom >= 3}>+</button><button type="button" className={styles.secondary} onClick={() => setViewerZoom(1)}>По размер</button><button type="button" className={styles.primary} onClick={() => setViewerImage(null)}>Затвори</button></div>
      {viewerImage && <div className={styles.viewerViewport}><div className={styles.viewerStage} style={{ aspectRatio: sourceRatio, width: `min(${viewerZoom * 100}%, ${viewerZoom * 100 * sourceRatio}cqh)` }}><img onLoad={(event) => { if (viewerImage === "source" || !previewUrl) recordSourceDimensions(event.currentTarget); }} src={viewerImage === "source" || !previewUrl ? props.sourceUrl : previewUrl} alt={viewerImage === "source" ? "Оригинална снимка" : mode === "studio" ? "Студиен резултат" : "Брандиран резултат"} />{viewerImage === "result" && mode === "branded" && !previewUrl && <img className={styles.liveLogo} src="/images/brand/logo-vector.svg" alt="" aria-hidden="true" style={liveLogoStyle} />}</div></div>}
    </dialog>
  </section>;
}

