import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel, StatusBadge } from "@/app/admin/ui/components";
import { archiveMachineDossier, restoreMachineDossier, saveMachineDossier } from "../actions";
import { machineLabel } from "../labels";
import { MachineSpecificationsForm } from "../specification-form";
import { MachineGalleryManager } from "../machine-gallery-manager";
import { TechnicalDocumentManager } from "../technical-document-manager";

export default async function MachineDossierPage({ params, searchParams }: { params: Promise<{ machineId: string }>; searchParams: Promise<{ saved?: string; saved_media?: string; saved_specs?: string; saved_documents?: string; error?: string; transition?: string }> }) {
  const staff = await requireStaffPage("admin:read");
  const { machineId } = await params;
  const { saved, saved_media, saved_specs, saved_documents, error, transition } = await searchParams;
  const { data: machine, error: loadError } = await staff.client.from("machines")
    .select("id,catalog_number,category_id,manufacturer_id,model,identity_state,condition,review_status,publication_status,deleted_at,updated_at,row_version")
    .eq("id", machineId).maybeSingle();
  if (loadError) return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}><StatePanel state="unavailable">Досието не е достъпно.</StatePanel></AdminFrame>;
  if (!machine) notFound();
  const [{ data: categories, error: categoriesError }, { data: manufacturers, error: manufacturersError }, { data: translation, error: translationError }, { data: listings, error: listingsError }, confidentialSerial] = await Promise.all([
    staff.client.from("categories").select("id,slug").order("sort_order").limit(500),
    staff.client.from("manufacturers").select("id,name").order("name").limit(500),
    staff.client.from("machine_translations").select("title,description").eq("machine_id", machineId).eq("locale", "bg-BG").maybeSingle(),
    staff.client.from("listings").select("id,kind,listing_code,rental_status,sale_status,review_status,publication_status,amount,currency,price_mode,price_unit,vat_included,row_version").eq("machine_id", machineId).is("deleted_at", null),
    staff.roles.includes("owner") ? staff.client.rpc("phase081_machine_serial", { p_machine_id: machineId }) : Promise.resolve(null),
  ]);
  const listingTextResult = listings?.length ? await staff.client.from("listing_translations").select("listing_id,title,description").in("listing_id", listings.map((item) => item.id)).eq("locale", "bg-BG") : { data: [], error: null };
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
  const reusableImages = (reusableResult.data ?? []) as unknown as { asset_id: string; original_filename: string; review_status: string; processing_status: string; width_px: number | null; height_px: number | null }[];
  const orphanImages = (orphanResult.data ?? []) as unknown as { asset_id: string; original_filename: string; processing_status: string; ingest_recovery_status: string; created_at: string }[];
  const canEditMachineIdentity = staff.roles.some((role) => role === "owner" || role === "admin");
  const formDataAvailable = !categoriesError && !manufacturersError && !translationError && !listingsError && !listingTextResult.error;
  const message = error === "conflict" ? "Досието е променено от друг потребител. Обновете страницата и прегледайте актуалните данни." : error === "revision_required" ? "Публикувано съдържание се редактира чрез одобрена редакция във Phase 08.7." : error === "category_specs" ? "Категорията не може да се смени, докато досието има спецификации. Запазените стойности останаха непроменени." : error === "incomplete_dimension" ? "Въведете едновременно числова стойност и мерна единица за всяка размерност или оставете и двете празни." : error === "invalid_specs" ? "Някоя стойност, мерна единица или диапазон не отговаря на дефиницията." : error === "media_attach_failed" ? "Медийният файл не беше свързан. Проверете достъпа и статуса му." : error === "stale_recovery" ? "Записът не е изчаквал 15 минути или вече е приключен; статусът му не е променен." : error ? "Промяната не беше записана. Проверете полетата и разрешенията." : null;
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>ДОСИЕ НА МАШИНА</p><h1>{machine.catalog_number}</h1><p className={styles.muted}>{translation?.title ?? machine.model ?? "Без заглавие"}</p></div><StatusBadge tone={machine.deleted_at ? "planned" : "ready"}>{machine.deleted_at ? "Архивирана" : machineLabel(machine.publication_status)}</StatusBadge></div>
    {saved && <StatePanel state="ready">Черновата е записана. Публичният каталог не е променен.</StatePanel>}
    {saved_specs && <StatePanel state="ready">Техническите спецификации са записани. Публичният каталог не е променен.</StatePanel>}
    {transition && <StatePanel state="ready">Промяната е изпълнена: {transition}.</StatePanel>}
    {message && <StatePanel state={error === "conflict" ? "error" : "unavailable"}>{message}</StatePanel>}
    {loadError ? <StatePanel state="unavailable">Свързаните данни не са достъпни.</StatePanel> : <section className={styles.section}>
      <h2>Физически актив</h2>
      {editable && formDataAvailable ? <form action={saveMachineDossier} className={styles.form}>
        <input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/>
        <div className={styles.grid}>
          <label className={styles.field}>Заглавие<input className={styles.control} name="title" maxLength={240} defaultValue={translation?.title ?? ""}/></label>
          {canEditMachineIdentity ? <>
            <label className={styles.field}>Инвентарен номер<input className={styles.control} name="catalogNumber" required maxLength={80} defaultValue={machine.catalog_number}/></label>
            <label className={styles.field}>Категория<select className={styles.control} name="categoryId" required defaultValue={machine.category_id}>{(categories ?? []).map((item) => <option value={item.id} key={item.id}>{item.slug}</option>)}</select></label>
            <label className={styles.field}>Производител<select className={styles.control} name="manufacturerId" defaultValue={machine.manufacturer_id ?? ""}><option value="">Непосочен</option>{(manufacturers ?? []).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
            <label className={styles.field}>Модел<input className={styles.control} name="model" maxLength={160} defaultValue={machine.model ?? ""}/></label>
          </> : <>
            <input type="hidden" name="catalogNumber" value={machine.catalog_number}/>
            <input type="hidden" name="categoryId" value={machine.category_id}/>
            <input type="hidden" name="manufacturerId" value={machine.manufacturer_id ?? ""}/>
            <input type="hidden" name="model" value={machine.model ?? ""}/>
            <p className={styles.muted}>Инвентарен номер, категория, производител и модел се управляват от Owner или Administrator.</p>
          </>}
          {staff.roles.some((role) => role === "owner" || role === "admin") ? <label className={styles.field}>Техническо състояние<select className={styles.control} name="condition" defaultValue={machine.condition}><option value="unknown">Неизвестно</option><option value="operational">Работоспособна</option><option value="maintenance">В сервиз</option><option value="retired">Изведена от употреба</option></select></label> : <input type="hidden" name="condition" value="unknown"/>}
          {staff.roles.includes("owner") && <fieldset className={styles.section}><legend>Поверителен сериен номер</legend>{confidentialSerial?.error ? <StatePanel state="unavailable">Поверителните данни не са достъпни; записването на досието ще запази текущия сериен номер.</StatePanel> : confidentialSerial?.data === null ? <p className={styles.muted}>Няма записан сериен номер.</p> : confidentialSerial?.data === "" ? <p className={styles.muted}>Записана е празна стойност за серийния номер.</p> : <p className={styles.muted}>Серийният номер е зареден поверително.</p>}<label className={styles.field}>Действие<select className={styles.control} name="serialAction" defaultValue="unchanged"><option value="unchanged">Без промяна</option><option value="replace">Задай или замени</option><option value="clear">Изчисти</option></select></label><label className={styles.field}>Сериен номер<input className={styles.control} name="serialNumber" defaultValue={confidentialSerial?.error ? "" : confidentialSerial?.data ?? ""} autoComplete="off"/></label></fieldset>}
          <p>Физическа идентичност: <strong>{machineLabel(machine.identity_state)}</strong> · Техническо състояние: {machineLabel(machine.condition)} · Версия на досието: {machine.row_version}</p>
        </div>
        <label className={styles.field}>Описание<textarea className={styles.control} name="description" maxLength={5000} rows={4} defaultValue={translation?.description ?? ""}/></label>
        <div className={styles.grid}>{(["rental", "sale"] as const).map((kind) => {const existing = listings?.find((item) => item.kind === kind);const translated = existing ? textByListing.get(existing.id) : null;const isOwnerOrAdmin = staff.roles.some((role) => role === "owner" || role === "admin");const availability = kind === "rental" ? existing?.rental_status : existing?.sale_status;const editorLocked=existing!==undefined&&!isOwnerOrAdmin&&(existing.publication_status!=="draft"||existing.review_status!=="draft"||existing.amount!==null||existing.currency!==null||existing.price_mode!==null||existing.price_unit!==null||existing.vat_included!==null||availability!=="unknown");return <fieldset className={styles.section} key={kind}><legend>{kind === "rental" ? "Оферта за наем" : "Оферта за продажба"}</legend><label><input type="checkbox" name={`${kind}Enabled`} value="on" defaultChecked={Boolean(existing)} disabled={editorLocked}/> Включи в записването</label><p className={styles.muted}>Премахването на отметката не изтрива съществуваща оферта.</p>{editorLocked && <p className={styles.muted}>Защитените търговски стойности не могат да се редактират от редактор.</p>}<label className={styles.field}>Код<input className={styles.control} name={`${kind}Code`} maxLength={80} disabled={editorLocked} defaultValue={existing?.listing_code ?? `${machine.catalog_number}-${kind === "rental" ? "R" : "S"}`}/></label><label className={styles.field}>Заглавие<input className={styles.control} name={`${kind}Title`} maxLength={240} disabled={editorLocked} defaultValue={translated?.title ?? ""}/></label><label className={styles.field}>Описание<input className={styles.control} name={`${kind}Description`} maxLength={5000} disabled={editorLocked} defaultValue={translated?.description ?? ""}/></label><p>Преглед: {existing ? machineLabel(existing.review_status) : "няма оферта"} · Наличност: {existing ? machineLabel(availability) : "няма оферта"}</p>{isOwnerOrAdmin && <fieldset className={styles.section}><legend>Цена и наличност</legend><label className={styles.field}>Действие<select className={styles.control} name={`${kind}CommercialAction`} defaultValue="unchanged"><option value="unchanged">Без промяна</option><option value="update">Обнови цената и наличността</option></select></label><label className={styles.field}>Цена<input className={styles.control} name={`${kind}Amount`} type="number" min="0" step="0.01" defaultValue={existing?.amount ?? ""}/></label><label className={styles.field}>Валута<input className={styles.control} name={`${kind}Currency`} maxLength={3} pattern="[A-Za-z]{3}" defaultValue={existing?.currency?.trim() ?? ""}/></label><label className={styles.field}>Начин на ценообразуване<select className={styles.control} name={`${kind}PriceMode`} defaultValue={existing?.price_mode ?? ""}><option value="">Не е посочен</option><option value="fixed">Фиксирана цена</option><option value="from">Цена от</option><option value="on_request">По запитване</option></select></label><label className={styles.field}>Единица<input className={styles.control} name={`${kind}PriceUnit`} maxLength={80} defaultValue={existing?.price_unit ?? ""}/></label><label className={styles.field}>ДДС<select className={styles.control} name={`${kind}VatIncluded`} defaultValue={existing?.vat_included == null ? "" : String(existing.vat_included)}><option value="">Не е посочено</option><option value="true">Включен</option><option value="false">Не е включен</option></select></label><label className={styles.field}>Наличност<select className={styles.control} name={`${kind}Availability`} defaultValue={kind === "rental" ? existing?.rental_status ?? "unknown" : existing?.sale_status ?? "unknown"}>{(kind === "rental" ? ["unknown","available","reserved","rented","unavailable"] : ["unknown","available","reserved","sold","withdrawn"]).map((status) => <option key={status} value={status}>{machineLabel(status)}</option>)}</select></label><p className={styles.muted}>Промяната се записва само когато е избрано „Обнови цената и наличността“. Публикувани оферти изискват прегледана редакция.</p></fieldset>}</fieldset>})}</div>

        <button className={styles.button} type="submit">Запази чернова</button>
      </form> : editable && !formDataAvailable ? <StatePanel state="unavailable">Основните данни за редакция не са достъпни; досието не може да бъде записано безопасно.</StatePanel> : <StatePanel state="not_implemented">{machine.deleted_at ? "Досието е архивирано; възстановяване е отделно действие." : "Редакция на публикувана машина изисква revision workflow (Phase 08.7)."}</StatePanel>}
      {staff.roles.includes("owner") && <div className={styles.actions}>
        {machine.deleted_at ? <form action={restoreMachineDossier}><input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/><button className={styles.secondary}>Възстанови</button></form> : !machine.deleted_at && machine.publication_status !== "published" && <form action={archiveMachineDossier}><input type="hidden" name="machineId" value={machine.id}/><input type="hidden" name="rowVersion" value={machine.row_version}/><button className={styles.secondary}>Архивирай досието</button></form>}
      </div>}
    </section>}
    <MachineSpecificationsForm machineId={machineId} rowVersion={machine.row_version} definitions={definitions} values={specifications ?? []} editable={editable && !specificationsError && !definitionsError && !definitionTranslationsError} completeness={completenessRow as { required_count: number; completed_required_count: number; missing_required: { stable_key: string }[] } | null} completenessAvailable={!completenessError}/>
    <MachineGalleryManager machineId={machineId} rowVersion={machine.row_version} images={galleryImages} reusableImages={reusableImages} orphanImages={orphanImages} canRetire={staff.roles.some((role) => role === "owner" || role === "admin")} editable={editable} loadUnavailable={Boolean(galleryError || mediaResult.error || reusableResult.error || orphanResult.error)} feedback={saved_media}/>
    <TechnicalDocumentManager machineId={machineId} rowVersion={machine.row_version} documents={technicalDocuments} manufacturers={(manufacturers ?? []) as {id:string;name:string}[]} available={availableDocuments} recoveries={documentRecoveries} offerings={documentOfferings} editable={editable} canUploadOwnerOnly={staff.roles.includes("owner")} canRecover={canRecoverDocuments} loadUnavailable={Boolean(documentResult.error || availableDocumentResult.error || recoveryResult.error || documentsError || listingVersionResult.error)} feedback={saved_documents}/>
    <section className={styles.section}><h2>Legacy provenance</h2><StatePanel state="not_implemented">Няма legacy import или identity merge във PHASE 08.1.</StatePanel></section>
  </AdminFrame>;
}

