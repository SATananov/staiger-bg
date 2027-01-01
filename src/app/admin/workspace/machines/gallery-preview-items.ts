export type GalleryLightboxItem = {
  src: string;
  alt: string;
  caption: string;
  filename: string;
  id: string;
};

type GalleryImage = {
  media_id: string;
  alt_text_by_locale: Record<string,string>;
  asset: {original_filename: string | null; ingest_recovery_status?: string; processing_status: string} | null;
};

// The caller supplies only the authorized gallery for the current machine.
export function buildGalleryPreviewItems(images: readonly GalleryImage[], machineId: string, machineLabel: string): GalleryLightboxItem[] {
  const ready = images.filter(image => image.asset?.ingest_recovery_status === "ready" &&
    ["ready","review"].includes(image.asset.processing_status));
  return ready.map((image,index) => {
    const caption = `${machineLabel} — Снимка ${index+1} от ${ready.length}`;
    return {
      src: `/api/admin/media/${image.media_id}/preview?machineId=${machineId}&variant=thumbnail`,
      alt: image.alt_text_by_locale?.["bg-BG"] || caption,
      caption, filename: image.asset?.original_filename ?? "Име на източника не е налично", id: image.media_id,
    };
  });
}

export function moveGalleryIndex(index:number, direction:number, count:number): number {
  return Math.max(0,Math.min(Math.max(0,count-1),index+direction));
}
