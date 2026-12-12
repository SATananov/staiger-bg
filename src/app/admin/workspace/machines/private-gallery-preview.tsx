"use client";

import Image from "next/image";
import { useState } from "react";

export function PrivateGalleryPreview({ src, alt }: { src: string; alt: string }) {
  const [unavailable, setUnavailable] = useState(false);
  if (unavailable) return <div className="machine-gallery-preview-unavailable" role="status">Визуализацията временно не е достъпна. Оригиналът не е променен.</div>;
  return <Image src={src} alt={alt} fill sizes="(max-width: 600px) 100vw, 33vw" unoptimized onError={() => setUnavailable(true)} />;
}
