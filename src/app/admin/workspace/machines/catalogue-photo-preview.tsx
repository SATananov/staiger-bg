"use client";

/* eslint @next/next/no-img-element: off -- The same-origin endpoint authorizes access and redirects to a short-lived private thumbnail. */

import { useState } from "react";
import styles from "@/app/admin/admin.module.css";

export function CataloguePhotoPreview({ src, alt, compact = false }: { src: string; alt: string; compact?: boolean }) {
  const [unavailable, setUnavailable] = useState(false);
  return unavailable
    ? <span className={compact ? styles.catalogueThumbFallback : styles.machineCardPreviewFallback} role="status">Снимката временно не е достъпна</span>
    : <img className={compact ? styles.catalogueThumbImage : styles.machineCardPreviewImage} src={src} alt={alt} loading="lazy" decoding="async" onError={() => setUnavailable(true)} />;
}
