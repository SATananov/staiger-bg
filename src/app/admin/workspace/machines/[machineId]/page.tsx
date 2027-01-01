import {requireMachineAccess} from "@/app/admin/staff/machine-access-check";
import dossierUi from "../dossier-ux.module.css";
import { DossierTabIcon } from "../dossier-tab-icon";
import { ListingLanguageSummary, DossierEventSummary } from "../dossier-related-data";
import { PublishedMachineOverview } from "../published-machine-overview";
import { MachinePurposeDraft } from "../machine-purpose-draft";
import { MachinePurpose } from "../machine-purpose";
import { ConfirmSubmit } from "@/app/admin/ui/confirm-submit";
import {AdminOption} from "@/lib/admin/admin-option";
import {AdminText} from "@/lib/admin/admin-locale-context";
import { notFound } from "next/navigation";
import {RemovalPanel} from "../removal-panel";
import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel, StatusBadge } from "@/app/admin/ui/components";
import { archiveMachineDossier, restoreMachineDossier, saveMachineDossier } from "../actions";
import { machineLabel } from "../labels";
import { MachineSpecificationsForm } from "../specification-form";
import { MachineGalleryManager } from "../machine-gallery-manager";
import { TechnicalDocumentManager } from "../technical-document-manager";
import { DossierNavigationGuard } from "../dossier-navigation-guard";
import { PrivateGalleryPreview } from "../private-gallery-preview";
import {buildGalleryPreviewItems} from "../gallery-preview-items";
import { chooseMachineAdminPreview, normalizedMediaRole } from "../image-selection";

export default async function MachineDossierPage({ params, searchParams }: { params: Promise<{ machineId: string }>; searchParams: Promise<{ removal_error?: string; purposeSaved?: string; purposeError?: string; draftSaved?: string; draftError?: string; saved?: string; saved_media?: string; saved_specs?: string; saved_documents?: string; error?: string; transition?: string; tab?:string; returnTo?: string }> }) {
  const staff = await requireStaffPage("admin:read");
 await requireMachineAccess(staff);
  const { machineId } = await params;
  const { removal_error, purposeSaved, purposeError, draftSaved, draftError, saved, saved_media, saved_specs, saved_documents, error, transition, tab="overview", returnTo: requestedReturnTo } = await searchParams;
  const returnTo = requestedReturnTo?.startsWith("/admin/workspace/machines?") && !requestedReturnTo.includes("\\") ? requestedReturnTo : "/admin/workspace/machines";
  const activeTab=["overview","specifications","gallery","documents","sale","rental","translations","history"].includes(tab)?tab:"overview";
  const { data: machine, error: loadError } = await staff.client.from("machines")
    .select("id,catalog_number,category_id,manufacturer_id,model,identity_state,condition,review_status,publication_status,deleted_at,updated_at,row_version")
    .eq("id", machineId).maybeSingle();
  if (loadError) return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <DossierNavigationGuard /><StatePanel state="unavailable"><AdminText text="Досието не е достъпно."/></StatePanel></AdminFrame>;
  if (!machine) notFound();
  const [{ data: categories, error: categoriesError }, { data: categoryTranslations }, { data: manufacturers, error: manufacturersError }, { data: translation, error: translationError }, { data: allTranslations, error: allTranslationsError }, { data: listings, error: listingsError }, confidentialSerial] = await Promise.all([
    staff.client.from("categories").select("id,slug").order("sort_order").limit(500),
    staff.client.from("category_translations").select("category_id,name").eq("locale", "bg-BG"),
    staff.client.from("manufacturers").select("id,name").order("name").limit(500),
    staff.client.from("machine_translations").select("title,description").eq("machine_id", machineId).eq("locale", "bg-BG").maybeSingle(),
    staff.client.from("machine_translations").select("locale,title,description,review_status,publication_status").eq("machine_id",machineId).order("locale"),
    staff.client.from("listings").select("id,kind,listing_code,rental_status,sale_status,review_status,publication_status,amount,currency,price_mode,price_unit,vat_included,row_version").eq("machine_id", machineId).is("deleted_at", null),
    staff.roles.includes("owner") ? staff.client.rpc("phase081_machine_serial", { p_machine_id: machineId }) : Promise.resolve(null),
  ]);
  const categoryNameById = new Map((categoryTranslations ?? []).map((item) => [item.category_id, item.name]));
  const listingTextResult = listings?.length ? await staff.client.from("listing_translations").select("listing_id,title,description").in("listing_id", listings.map((item) => item.id)).eq("locale", "bg-BG") : { data: [], error: null };
  const listingLanguages = activeTab==="translations" && listings?.length
    ? await staff.client.from("listing_translations").select("listing_id,locale,title,description,review_status,publication_status").in("listing_id",listings.map(item=>item.id))
    : {data:[],error:null};
  const canReadDossierEvents = staff.roles.some(role=>role==="owner"||role==="admin");
  const dossierEvents = activeTab==="history" && canReadDossierEvents
    ? await staff.client.rpc("admin_machine_dossier_event_details",{p_machine_id:machineId})
    : {data:[],error:null};
  const listingTexts = listingTextResult.data;
  const textByListing = new Map((listingTexts ?? []).map((item) => [item.listing_id, item]));
  const [{ data: gallery, error: galleryError }, { data: documents, error: documentsError }, { data: specifications, error: specificationsError }] = await Promise.all([
    staff.client.from("machine_media").select("media_id,sort_order,is_main,alt_text_by_locale,caption_by_locale").eq("machine_id", machineId).is("deleted_at", null).order("sort_order"),
    listings?.length ? staff.client.from("listing_documents").select("listing_id,media_id,document_role").in("listing_id", listings.map((item) => item.id)).is("deleted_at", null) : Promise.resolve({ data: [], error: null }),
    staff.client.from("machine_specifications").select("definition_id,text_value,integer_value,decimal_value,boolean_value,enum_value,dimensions_value,value_unit,raw_value,review_status").eq("machine_id", machineId),
  ]);
  const relatedMediaIds = [...new Set([...(gallery ?? []).map((item) => item.media_id), ...(documents ?? []).map((item) => item.media_id)])];
  const mediaResult = relatedMediaIds.length ? await staff.client.from("media_assets").select("id,original_filename,mime_type,sha256,review_status,processing_status,ingest_recovery_status,width_px,height_px,source_provenance").in("id", relatedMediaIds) : { data: [], error: null };
  const mediaAssets = mediaResult.data;
  const assetById = new Map((mediaAssets ?? []).map((asset) => [asset.id, asset]));
  const listingMediaIds = [...new Set((documents ?? []).map((item) => item.media_id))];
  const listingVersionResult = listingMediaIds.length ? await staff.client.from("technical_document_versions").select("id,media_asset_id").in("media_asset_id", listingMediaIds) : { data: [], error: null };
  const documentVersionByAsset = new Map((listingVersionResult.data ?? []).map((item) => [item.media_asset_id, item.id]));
  const galleryImages = (gallery ?? []).map((item) => ({
    ...item,
    alt_text_by_locale: item.alt_text_by_locale as Record<string, string>,
    caption_by_locale: item.caption_by_locale as Record<string, string>,
    asset: assetById.get(item.media_id) ?? null,
  }));
  const heroSelection = chooseMachineAdminPreview(galleryImages.flatMap((image) => image.asset ? [{
    id: image.media_id, isMain: image.is_main, reviewStatus: image.asset.review_status,
    role: normalizedMediaRole(image.asset.source_provenance), filename: image.asset.original_filename,
    mimeType: image.asset.mime_type, ingestStatus: image.asset.ingest_recovery_status, processingStatus: image.asset.processing_status,
    galleryImage: image,
  }] : []));
  const heroImage = heroSelection?.image.galleryImage;
  const previewItems = buildGalleryPreviewItems(galleryImages,machineId,translation?.title ?? machine.model ?? machine.catalog_number);
  const heroPreviewIndex = heroImage ? previewItems.findIndex(item => item.id === heroImage.media_id) : -1;
  const categoryName = categoryNameById.get(machine.category_id) ?? (categories ?? []).find((item) => item.id === machine.category_id)?.slug ?? "Категорията не е посочена";
  const manufacturerName = (manufacturers ?? []).find((item) => item.id === machine.manufacturer_id)?.name ?? "Производителят не е посочен";
  const documentOfferings = (listings ?? []).map((listing) => ({
    id: listing.id, kind: listing.kind === "sale" ? "sale" as const : "rental" as const,
    documents: (documents ?? []).filter((doc) => doc.listing_id === listing.id).map((doc) => ({
      media_id: doc.media_id, document_role: doc.document_role,
      version_id: documentVersionByAsset.get(doc.media_id) ?? null,
      original_filename: assetById.get(doc.media_id)?.original_filename ?? "Технически документ",
    })),
  }));
  const [{ data: rawDefinitions, error: definitionsError }, { data: definitionTranslations, error: definitionTranslationsError }] = await Promise.all([
    staff.client.from("specification_definitions").select("id,category_id,stable_key,value_kind,unit_code,is_required,is_active,sort_order,allowed_values,allowed_units,minimum_value,maximum_value").eq("category_id", machine.category_id).order("sort_order").limit(500),
    staff.client.from("specification_definition_translations").select("definition_id,locale,label").eq("locale", "bg-BG"),
  ]);
  const definitionLabels = new Map((definitionTranslations ?? []).map((row) => [row.definition_id, row.label]));
  const definitions = (rawDefinitions ?? []).map((item) => ({ ...item, label: definitionLabels.get(item.id) ?? item.stable_key }));
  const canViewSourceEvidence = staff.roles.some((role) => role === "owner" || role === "admin");
  const unresolvedEvidenceResult = canViewSourceEvidence
    ? await staff.client.rpc("phase11_machine_unresolved_specification_evidence", { p_machine_id: machineId })
    : { data: [], error: null };
  const unresolvedEvidence = (unresolvedEvidenceResult.data ?? []) as { source_record_id: string; reason: string; source_record: Record<string, unknown>; recorded_at: string }[];
  const { data: completenessRow, error: completenessError } = await staff.client.from("phase082_machine_specification_completeness").select("required_count,completed_required_count,missing_required").eq("machine_id", machineId).maybeSingle();
  const editable = machine.publication_status === "draft" && !machine.deleted_at;
  const canRecoverDocuments = staff.roles.some((role) => role === "owner" || role === "admin");
  const [documentResult, availableDocumentResult, recoveryResult] = await Promise.all([
    staff.client.rpc("phase084_machine_documents", { p_machine_id: machineId }),
    editable ? staff.client.rpc("phase084_available_machine_documents", { p_machine_id: machineId }) : Promise.resolve({ data: [], error: null }),
    editable && canRecoverDocuments ? staff.client.rpc("phase084_machine_document_recoveries", { p_machine_id: machineId }) : Promise.resolve({ data: [], error: null }),
  ]);
  const technicalDocuments = (documentResult.data ?? []) as unknown as Parameters<typeof TechnicalDocumentManager>[0]["documents"];
  const availableDocuments = (availableDocumentResult.data ?? []) as unknown as Parameters<typeof TechnicalDocumentManager>[0]["available"];
  const documentRecoveries = (recoveryResult.data ?? []) as unknown as Parameters<typeof TechnicalDocumentManager>[0]["recoveries"];
  const [reusableResult, orphanResult] = editable ? await Promise.all([staff.client.rpc("phase083_list_reusable_machine_images", { p_machine_id: machineId }), staff.client.rpc("phase083_list_unassociated_machine_images", { p_machine_id: machineId })]) : [{ data: [], error: null }, { data: [], error: null }];
  const reusableRows = (reusableResult.data ?? []) as unknown as { asset_id: string; original_filename: string; review_status: string; processing_status: string; width_px: number | null; height_px: number | null }[];
  const reusableIds = reusableRows.map((row) => row.asset_id);
  const { data: reusableAssetDetails } = reusableIds.length ? await staff.client.from("media_assets")
    .select("id,original_filename,mime_type,ingest_recovery_status,processing_status,source_provenance")
    .in("id", reusableIds) : { data: [] };
  const reusableDetailById = new Map((reusableAssetDetails ?? []).map((asset) => [asset.id, asset]));
  const reusableImages = reusableRows.flatMap((row, index) => {
    const asset = reusableDetailById.get(row.asset_id);
    if (!asset) return [];
    const role = normalizedMediaRole(asset.source_provenance);
    const selection = chooseMachineAdminPreview([{
      id: row.asset_id, isMain: false, reviewStatus: row.review_status, role,
      filename: row.original_filename, mimeType: asset.mime_type, ingestStatus: asset.ingest_recovery_status, processingStatus: row.processing_status,
    }]);
    if (!selection) return [];
    return [{ ...row, label: `Изображение за преглед ${String(index + 1).padStart(2, "0")}`, provisional: true }];
  });
  const orphanImages = (orphanResult.data ?? []) as unknown as { asset_id: string; original_filename: string; processing_status: string; ingest_recovery_status: string; created_at: string }[];
  const canEditMachineIdentity = staff.roles.some((role) => role === "owner" || role === "admin");
  const formDataAvailable = !categoriesError && !manufacturersError && !translationError && !listingsError && !listingTextResult.error;
  const message = error === "conflict" ? "Досието е променено от друг потребител. Обновете страницата и прегледайте актуалните данни." : error === "revision_required" ? "Публикувано съдържание се редактира чрез одобрена редакция във Phase 08.7." : error === "category_specs" ? "Категорията не може да се смени, докато досието има спецификации. Запазените стойности останаха непроменени." : error === "incomplete_dimension" ? "Въведете едновременно числова стойност и мерна единица за всяка размерност или оставете и двете празни." : error === "invalid_specs" ? "Някоя стойност, мерна единица или диапазон не отговаря на дефиницията." : error === "media_attach_failed" ? "Медийният файл не беше свързан. Проверете достъпа и статуса му." : error === "stale_recovery" ? "Записът не е изчаквал 15 минути или вече е приключен; статусът му не е променен." : error ? "Промяната не беше записана. Проверете полетата и разрешенията." : null;
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <DossierNavigationGuard />
    <div className={styles.dossierSurface+" "+dossierUi.surface} data-dossier-machine-id={machineId} data-dossier-window-label={machine.catalog_number+" · "+(translation?.title ?? machine.model ?? machine.catalog_number)}>
    <section className={styles.machineHero+" "+dossierUi.hero} aria-labelledby="machine-title">
      <div className={styles.machineHeroMedia}>{heroImage ? <PrivateGalleryPreview items={heroPreviewIndex >= 0 ? previewItems : undefined} itemIndex={heroPreviewIndex >= 0 ? heroPreviewIndex : 0} src={`/api/admin/media/${heroImage.media_id}/preview?machineId=${machineId}&variant=thumbnail`} alt={heroImage.alt_text_by_locale?.["bg-BG"] || translation?.title || machine.model || "Снимка на машината"}/> : <div className={styles.emptyMediaHint}><AdminText text="Няма налична снимка за административен преглед"/></div>}</div>
      <div className={styles.machineHeroCopy}><p className={styles.eyebrow}><AdminText text="МАШИННО ДОСИЕ"/></p><h1 id="machine-title">{translation?.title ?? machine.model ?? "Без заглавие"}</h1><p className={styles.machineHeroCode}>Инвентарен № {machine.catalog_number}</p><p className={styles.muted}>{manufacturerName} · {machine.model ?? "Моделът не е посочен"} · {categoryName}</p><div className={styles.machineHeroStatuses}><StatusBadge tone={machine.deleted_at ? "planned" : "ready"}>Публикация · <AdminText text={machine.deleted_at ? "Архивирана" : machineLabel(machine.publication_status)}/></StatusBadge><StatusBadge tone="neutral"><AdminText text={machineLabel(machine.identity_state)}/> идентичност</StatusBadge><StatusBadge tone="neutral">Преглед · <AdminText text={machineLabel(machine.review_status)}/></StatusBadge><StatusBadge tone="neutral"><AdminText text={machineLabel(machine.condition)}/></StatusBadge></div>{heroImage && heroSelection?.provisional && <p className={styles.provisionalNote}><AdminText text="Временна визуализация само за администрацията. Снимката не е одобрена като основна и няма да бъде публикувана автоматично."/></p>}<div className={styles.machineHeroActions+" "+dossierUi.actions}>{staff.roles.some(role=>role==="owner"||role==="admin")&&<Link className={styles.secondary} href={"/admin/workspace/availability?machine="+machineId}>Наличност и календар</Link>}{machine.publication_status==="published" && machine.review_status==="approved" && !machine.deleted_at && staff.roles.some(role=>role==="owner"||role==="admin") && <Link className={styles.secondary} href={`/admin/workspace/machines/${machineId}/revision`}><AdminText text="Редакция на публикувани текстове"/></Link>}<Link className={styles.secondary} href={returnTo}><AdminText text="Назад към каталога"/></Link><Link className={styles.secondary} href={`/admin/workspace/machines/${machineId}?tab=gallery&returnTo=${encodeURIComponent(returnTo)}`}><AdminText text="Отвори галерията"/></Link></div></div>
    </section>
    <nav className={styles.dossierTabs+" "+dossierUi.tabs} aria-label="Раздели на машинното досие">{([["overview","Общ преглед"],["specifications","Характеристики"],["gallery","Галерия"],["documents","Документи"],["sale","Продажба"],["rental","Наем"],["translations","Преводи"],["history","История"]] as const).map(([key,label])=><Link key={key} href={`/admin/workspace/machines/${machineId}?tab=${key}&returnTo=${encodeURIComponent(returnTo)}`} aria-current={activeTab===key?"page":undefined}><DossierTabIcon name={key}/><AdminText text={label}/></Link>)}</nav>
    {activeTab==="overview" && !machine.deleted_at && !listingsError && staff.roles.some(role=>role==="owner"||role==="admin") &&
      <MachinePurpose machineId={machineId} version={Number(machine.row_version)} listings={listings ?? []}
        owner={staff.roles.includes("owner")} saved={purposeSaved==="1"} error={purposeError}/>}
    {activeTab==="overview" && listingsError && <StatePanel state="unavailable"><AdminText text="Офертите не са достъпни."/></StatePanel>}
    {!editable && !machine.deleted_at && machine.publication_status==="published" &&
      (activeTab==="sale" || activeTab==="rental") && staff.roles.some(role=>role==="owner"||role==="admin") &&
      (()=>{const listing=listings?.find(item=>item.kind===activeTab && item.publication_status==="draft");
        return listing ? <MachinePurposeDraft machineId={machineId} listing={listing}
          translation={textByListing.get(listing.id)} saved={draftSaved==="1"} error={draftError}/> : null;})()}
    {saved && <StatePanel state="ready"><AdminText text="Черновата е записана. Публичният каталог не е променен."/></StatePanel>}
    {saved_specs && <StatePanel state="ready"><AdminText text="Техническите спецификации са записани. Публичният каталог не е променен."/></StatePanel>}
    {transition && <StatePanel state="ready">Промяната е изпълнена: {transition}.</StatePanel>}
    {message && <StatePanel state={error === "conflict" ? "error" : "unavailable"}><AdminText text={message}/></StatePanel>}
    {loadError ? <StatePanel state="unavailable"><AdminText text="Свързаните данни не са достъпни."/></StatePanel> : <details className={styles.dossierPanel} hidden={!['overview','sale','rental'].includes(activeTab)} open={["overview","sale","rental"].includes(activeTab)}>
      <summary><AdminText text={activeTab === "sale" ? "Продажба" : activeTab === "rental" ? "Наем" : "Общ преглед"}/></summary><section className={styles.section}>
      {activeTab === "overview" && editable && <h2><AdminText text="Физически актив"/></h2>}
      {editable && formDataAvailable ? <form action={saveMachineDossier} className={styles.form}>
        <input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/>
        {activeTab !== "overview" && <><input type="hidden" name="title" value={translation?.title ?? ""}/><input type="hidden" name="catalogNumber" value={machine.catalog_number}/><input type="hidden" name="categoryId" value={machine.category_id}/><input type="hidden" name="manufacturerId" value={machine.manufacturer_id ?? ""}/><input type="hidden" name="model" value={machine.model ?? ""}/><input type="hidden" name="condition" value={machine.condition}/><input type="hidden" name="description" value={translation?.description ?? ""}/><input type="hidden" name="serialAction" value="unchanged"/></>}
        {activeTab === "overview" && <>
        <div className={styles.machineOverviewGrid}>
          <fieldset className={styles.overviewGroup}><legend><AdminText text="Основни данни"/></legend><label className={styles.field}><AdminText text="Заглавие"/><input className={styles.control} name="title" maxLength={240} defaultValue={translation?.title ?? ""}/></label>
          {canEditMachineIdentity ? <>
            <label className={styles.field}><AdminText text="Инвентарен номер"/><input className={styles.control} name="catalogNumber" required maxLength={80} defaultValue={machine.catalog_number}/></label>
            <label className={styles.field}><AdminText text="Категория"/><select className={styles.control} name="categoryId" required defaultValue={machine.category_id}>{(categories ?? []).map((item) => <option value={item.id} key={item.id}>{categoryNameById.get(item.id) ?? item.slug}</option>)}</select></label>
            <label className={styles.field}><AdminText text="Производител"/><select className={styles.control} name="manufacturerId" defaultValue={machine.manufacturer_id ?? ""}><AdminOption value="" text="Непосочен"/>{(manufacturers ?? []).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
            <label className={styles.field}><AdminText text="Модел"/><input className={styles.control} name="model" maxLength={160} defaultValue={machine.model ?? ""}/></label>
          </> : <>
            <input type="hidden" name="catalogNumber" value={machine.catalog_number}/>
            <input type="hidden" name="categoryId" value={machine.category_id}/>
            <input type="hidden" name="manufacturerId" value={machine.manufacturer_id ?? ""}/>
            <input type="hidden" name="model" value={machine.model ?? ""}/>
            <p className={styles.muted}><AdminText text="Инвентарен номер, категория, производител и модел се управляват от Owner или Administrator."/></p>
          </>}
          </fieldset><fieldset className={styles.overviewGroup}><legend><AdminText text="Състояние и защита"/></legend>{staff.roles.some((role) => role === "owner" || role === "admin") ? <label className={styles.field}><AdminText text="Техническо състояние"/><select className={styles.control} name="condition" defaultValue={machine.condition}><AdminOption value="unknown" text="Неизвестно"/><AdminOption value="operational" text="Работоспособна"/><AdminOption value="maintenance" text="За профилактика / В сервиз"/><AdminOption value="retired" text="Изведена от употреба"/></select></label> : <input type="hidden" name="condition" value="unknown"/>}
          {staff.roles.includes("owner") && <fieldset className={styles.section}><legend><AdminText text="Поверителен сериен номер"/></legend>{confidentialSerial?.error ? <StatePanel state="unavailable"><AdminText text="Поверителните данни не са достъпни; записването на досието ще запази текущия сериен номер."/></StatePanel> : confidentialSerial?.data === null ? <p className={styles.muted}><AdminText text="Няма записан сериен номер."/></p> : confidentialSerial?.data === "" ? <p className={styles.muted}><AdminText text="Записана е празна стойност за серийния номер."/></p> : <p className={styles.muted}><AdminText text="Серийният номер е зареден поверително."/></p>}<label className={styles.field}><AdminText text="Действие"/><select className={styles.control} name="serialAction" defaultValue="unchanged"><AdminOption value="unchanged" text="Без промяна"/><AdminOption value="replace" text="Задай или замени"/><AdminOption value="clear" text="Изчисти"/></select></label><label className={styles.field}><AdminText text="Сериен номер"/><input className={styles.control} name="serialNumber" defaultValue={confidentialSerial?.error ? "" : confidentialSerial?.data ?? ""} autoComplete="off"/></label></fieldset>}
          <p className={`${styles.technicalIdentity} ${styles.machineDescription}`}><AdminText text="Физическа идентичност:"/> <strong><AdminText text={machineLabel(machine.identity_state)}/></strong> · Техническо състояние: <AdminText text={machineLabel(machine.condition)}/></p>
          </fieldset>
        </div>
        <label className={`${styles.field} ${styles.machineDescription}`}><AdminText text="Описание"/><textarea className={styles.control} name="description" maxLength={5000} rows={4} defaultValue={translation?.description ?? ""}/></label>
        </>}
        {(activeTab === "sale" || activeTab === "rental") && <div className={styles.grid}>{(["rental", "sale"] as const).filter(kind => activeTab === kind).map((kind) => {const existing = listings?.find((item) => item.kind === kind);const translated = existing ? textByListing.get(existing.id) : null;const isOwnerOrAdmin = staff.roles.some((role) => role === "owner" || role === "admin");const availability = kind === "rental" ? existing?.rental_status : existing?.sale_status;const editorLocked=existing!==undefined&&!isOwnerOrAdmin&&(existing.publication_status!=="draft"||existing.review_status!=="draft"||existing.amount!==null||existing.currency!==null||existing.price_mode!==null||existing.price_unit!==null||existing.vat_included!==null||availability!=="unknown");return <fieldset className={styles.section} key={kind}><legend>{kind === "rental" ? "Оферта за наем" : "Оферта за продажба"}</legend><label><input type="checkbox" name={`${kind}Enabled`} value="on" defaultChecked={Boolean(existing)} disabled={editorLocked}/> <AdminText text="Включи в записването"/></label><p className={styles.muted}><AdminText text="Премахването на отметката не изтрива съществуваща оферта."/></p>{editorLocked && <p className={styles.muted}><AdminText text="Защитените търговски стойности не могат да се редактират от редактор."/></p>}<label className={styles.field}><AdminText text="Код"/><input className={styles.control} name={`${kind}Code`} maxLength={80} disabled={editorLocked} defaultValue={existing?.listing_code ?? `${machine.catalog_number}-${kind === "rental" ? "R" : "S"}`}/></label><label className={styles.field}><AdminText text="Заглавие"/><input className={styles.control} name={`${kind}Title`} maxLength={240} disabled={editorLocked} defaultValue={translated?.title ?? ""}/></label><label className={styles.field}><AdminText text="Описание"/><input className={styles.control} name={`${kind}Description`} maxLength={5000} disabled={editorLocked} defaultValue={translated?.description ?? ""}/></label><p>Преглед: {existing ? machineLabel(existing.review_status) : "няма оферта"} · Наличност: {existing ? machineLabel(availability) : "няма оферта"}</p>{isOwnerOrAdmin && <fieldset className={styles.section}><legend><AdminText text="Цена и наличност"/></legend><label className={styles.field}><AdminText text="Действие"/><select className={styles.control} name={`${kind}CommercialAction`} defaultValue="unchanged"><AdminOption value="unchanged" text="Без промяна"/><AdminOption value="update" text="Обнови цената и наличността"/></select></label><label className={styles.field}><AdminText text="Цена"/><input className={styles.control} name={`${kind}Amount`} type="number" min="0" step="0.01" defaultValue={existing?.amount ?? ""}/></label><label className={styles.field}><AdminText text="Валута"/><input className={styles.control} name={`${kind}Currency`} maxLength={3} pattern="[A-Za-z]{3}" defaultValue={existing?.currency?.trim() ?? ""}/></label><label className={styles.field}><AdminText text="Начин на ценообразуване"/><select className={styles.control} name={`${kind}PriceMode`} defaultValue={existing?.price_mode ?? ""}><AdminOption value="" text="Не е посочен"/><AdminOption value="fixed" text="Фиксирана цена"/><AdminOption value="from" text="Цена от"/><AdminOption value="on_request" text="По запитване"/></select></label><label className={styles.field}><AdminText text="Единица"/><input className={styles.control} name={`${kind}PriceUnit`} maxLength={80} defaultValue={existing?.price_unit ?? ""}/></label><label className={styles.field}><AdminText text="ДДС"/><select className={styles.control} name={`${kind}VatIncluded`} defaultValue={existing?.vat_included == null ? "" : String(existing.vat_included)}><AdminOption value="" text="Не е посочено"/><AdminOption value="true" text="Включен"/><AdminOption value="false" text="Не е включен"/></select></label><label className={styles.field}><AdminText text="Наличност"/><select className={styles.control} name={`${kind}Availability`} defaultValue={kind === "rental" ? existing?.rental_status ?? "unknown" : existing?.sale_status ?? "unknown"}>{(kind === "rental" ? ["unknown","available","reserved","rented","unavailable"] : ["unknown","available","reserved","sold","withdrawn"]).map((status) => <option key={status} value={status}><AdminText text={machineLabel(status)}/></option>)}</select></label><p className={styles.muted}><AdminText text="Промяната се записва само когато е избрано „Обнови цената и наличността“. Публикувани оферти изискват прегледана редакция."/></p></fieldset>}</fieldset>})}</div>}

        <div className={styles.formActionBar}><span className={styles.statusText}><AdminText text="Черновата остава непубликувана до отделен преглед."/></span><button className={styles.button} type="submit">{activeTab === "sale" || activeTab === "rental" ? "Запази офертата" : "Запази чернова"}</button></div>
      </form> : editable && !formDataAvailable ? <StatePanel state="unavailable"><AdminText text="Основните данни за редакция не са достъпни; досието не може да бъде записано безопасно."/></StatePanel> : machine.publication_status === "published" && !machine.deleted_at && (activeTab==="overview" || activeTab==="rental" || activeTab==="sale") ?
        <PublishedMachineOverview machineId={machineId} code={machine.catalog_number} model={machine.model}
          manufacturer={manufacturerName} category={categoryName} condition={machineLabel(machine.condition)}
          scope={activeTab==="rental"?"rental":activeTab==="sale"?"sale":"overview"}
          listings={listings??[]} titles={Object.fromEntries((listingTexts??[]).map(item=>[item.listing_id,item.title??""]))}
          unavailable={Boolean(listingsError || listingTextResult.error)}
          canManage={staff.roles.some(role=>role==="owner"||role==="admin")}
          canEditDraft={staff.roles.some(role=>role==="owner"||role==="admin"||role==="editor")}
          canRevise={machine.review_status==="approved" && staff.roles.some(role=>role==="owner"||role==="admin")}/>
        : <StatePanel state="unavailable">{machine.deleted_at ? "Досието е архивирано; възстановяването е отделно действие." : "Редакцията на това досие не е достъпна."}</StatePanel>}
      {staff.roles.includes("owner") && !machine.deleted_at && machine.publication_status !== "published" && <div className={styles.actions}>
        {machine.deleted_at ? <form action={restoreMachineDossier}><input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/><ConfirmSubmit className={styles.secondary} message="Да се възстанови ли досието?"><AdminText text="Възстанови"/></ConfirmSubmit></form> : !machine.deleted_at && machine.publication_status !== "published" && <form action={archiveMachineDossier}><input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/><ConfirmSubmit className={styles.secondary} message="Да се архивира ли машината? Можете да я възстановите от архива."><AdminText text="Архивирай досието"/></ConfirmSubmit></form>}
      </div>}
    </section></details>}
    {activeTab === "overview" && staff.roles.includes("owner") && <RemovalPanel id={machine.id} version={machine.row_version} code={machine.catalog_number} archived={Boolean(machine.deleted_at)} published={machine.publication_status==="published"} error={removal_error}/>}
    {activeTab==="specifications" && machine.publication_status==="published" && !machine.deleted_at &&
      staff.roles.some(role=>role==="owner"||role==="admin"||role==="editor") &&
      <div className={styles.actions}><Link className={styles.button} href={`/admin/workspace/machines/${machineId}/specification-revision`}><AdminText text="Редактирай характеристиките чрез чернова"/></Link></div>}
    <details className={styles.dossierPanel} hidden={activeTab!=="specifications"} open={activeTab==="specifications"}><summary><AdminText text="Технически характеристики"/></summary><MachineSpecificationsForm machineId={machineId} rowVersion={machine.row_version} definitions={definitions} values={specifications ?? []} editable={editable && !specificationsError && !definitionsError && !definitionTranslationsError} completeness={completenessRow as { required_count: number; completed_required_count: number; missing_required: { stable_key: string }[] } | null} completenessAvailable={!completenessError}/></details>
    {activeTab === "specifications" && <section className={styles.section} aria-labelledby="unresolved-source-evidence"><h2 id="unresolved-source-evidence"><AdminText text="Запазани неразрешени стойности от източника"/></h2><p className={styles.muted}><AdminText text="Оригиналните редове са запазени без автоматично преобразуване или измисляне на стойности."/></p>{!canViewSourceEvidence?<StatePanel state="permission_denied"><AdminText text="Достъпно само за Owner и Administrator."/></StatePanel>:unresolvedEvidenceResult.error?<StatePanel state="unavailable"><AdminText text="Изходните доказателства временно не са достъпни. Проверете разрешенията и локалната миграция M11."/></StatePanel>:unresolvedEvidence.length===0?<p className={styles.muted}><AdminText text="За това досие няма запазени неразрешени редове."/></p>:<div className={styles.languagePanels}>{unresolvedEvidence.map((item)=><details key={item.source_record_id}><summary>Изходен запис {item.source_record_id} · {item.reason==="normalization_unavailable"?"няма безопасна нормализация":item.reason==="unsupported_value_type"?"неподдържан тип":"типизирана стойност не е налична"}</summary><pre className={styles.sourceEvidence}>{JSON.stringify(item.source_record,null,2)}</pre></details>)}</div>}</section>}
    <details className={styles.dossierPanel} hidden={activeTab!=="gallery"} open={activeTab==="gallery"}><summary><AdminText text="Галерия"/></summary><MachineGalleryManager machineId={machineId} rowVersion={machine.row_version} images={galleryImages} reusableImages={reusableImages} orphanImages={orphanImages} canRetire={staff.roles.some((role) => role === "owner" || role === "admin")} editable={editable} loadUnavailable={Boolean(galleryError || mediaResult.error || reusableResult.error || orphanResult.error)} feedback={saved_media} machineLabel={translation?.title ?? machine.model ?? machine.catalog_number} userId={staff.userId} roles={staff.roles}/></details>
    <details className={styles.dossierPanel} hidden={activeTab!=="documents"} open={activeTab==="documents"}><summary><AdminText text="Технически документи"/></summary><TechnicalDocumentManager machineId={machineId} rowVersion={machine.row_version} documents={technicalDocuments} manufacturers={(manufacturers ?? []) as {id:string;name:string}[]} available={availableDocuments} recoveries={documentRecoveries} offerings={documentOfferings} editable={editable} canUploadOwnerOnly={staff.roles.includes("owner")} canRecover={canRecoverDocuments} loadUnavailable={Boolean(documentResult.error || availableDocumentResult.error || recoveryResult.error || documentsError || listingVersionResult.error)} feedback={saved_documents}/></details>
    {activeTab==="translations" && <ListingLanguageSummary machineId={machineId}
      listings={listings??[]} rows={(listingLanguages.data??[]) as unknown as Parameters<typeof ListingLanguageSummary>[0]["rows"]}
      failed={Boolean(listingsError||listingLanguages.error)}
      canRevise={machine.publication_status==="published" && machine.review_status==="approved" && !machine.deleted_at && canReadDossierEvents}/>}
    <details className={styles.dossierPanel} hidden={activeTab!=="translations"} open={activeTab==="translations"}><summary><AdminText text="Преводи"/></summary><section className={styles.section}>{allTranslationsError?<StatePanel state="unavailable"><AdminText text="Преводите не са достъпни."/></StatePanel>:<><p className={styles.muted}><AdminText text="Българският текст се редактира в общия преглед. Другите езици са показани без генериране или презаписване."/></p><div className={styles.languagePanels}>{([["bg-BG","Български"],["en-GB","English"],["el-GR","Ελληνικά"],["sr-Latn-RS","Srpski"]] as const).map(([locale,label])=>{const row=allTranslations?.find(t=>t.locale===locale);return <details key={locale} open={locale==="bg-BG"}><summary>{label} · <AdminText text={row?machineLabel(row.review_status):"Не е попълнен"}/></summary><p><strong>{row?.title??<AdminText text="Няма заглавие"/>}</strong></p><p className={styles.muted}>{row?.description??<AdminText text="Няма описание"/>}</p></details>})}</div></>}</section></details>
    {activeTab==="history" && <DossierEventSummary allowed={canReadDossierEvents}
      failed={Boolean(dossierEvents.error)} rows={(dossierEvents.data??[]) as unknown as Parameters<typeof DossierEventSummary>[0]["rows"]}/>}
    {activeTab==="history" && canReadDossierEvents && <div className={styles.actions}>
      <Link className={styles.button} href="/admin/audit"><AdminText text="Отвори одитната история"/></Link>
    </div>}

    <nav className={styles.dossierBottomNav} aria-label="Раздели на машинното досие · долна навигация"><p>{machine.catalog_number} · {translation?.title ?? machine.model ?? "Без заглавие"}</p><div className={styles.dossierBottomNavLinks+" "+dossierUi.bottomActions}><Link href={returnTo}><span aria-hidden="true">←</span> <AdminText text="Към каталога"/></Link><a href="#machine-title"><span aria-hidden="true">↑</span> <AdminText text="Към началото"/></a></div></nav>
    </div>
  </AdminFrame>;
}



