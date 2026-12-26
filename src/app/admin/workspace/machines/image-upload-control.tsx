"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "@/app/admin/admin.module.css";

type UploadFeedback = { name: string; message: string; kind: "success" | "pending" | "error" };

function messageFor(payload: Record<string, unknown>, status: number): { message: string; kind: UploadFeedback["kind"] } {
  if (payload.status === "awaiting_review" || payload.status === "reused") return { message: payload.status === "reused" ? "Използван е съществуващият оригинал; нов файл не е качван." : "Изображението е качено, обработено и свързано с черновата." , kind: "success" };
  if (payload.status === "stored_for_review" && payload.error === "gallery_limit_reached") return { message: "Файлът е запазен за преглед, но галерията е достигнала ограничението от 200 изображения.", kind: "pending" };
  if (payload.status === "stored_for_review" && payload.error === "conflict") return { message: "Файлът е запазен, но досието се промени паралелно. Обновете страницата и свържете файла от списъка с налични изображения.", kind: "pending" };
  if (payload.status === "stored_for_review") return { message: "Оригиналът е запазен, но връзката към галерията не завърши. Обновете страницата и опитайте свързване от списъка с налични изображения.", kind: "pending" };
  if (payload.error === "unsupported_media_format") return { message: "Форматът не се поддържа. Използвайте JPEG, PNG или WebP; GIF и HEIC не се преобразуват.", kind: "error" };
  if (payload.error === "revision_required") return { message: "Публикуваните изображения се променят само с одобрена редакция.", kind: "error" };
  if (payload.error === "conflict") return { message: "Досието е променено от друг потребител. Обновете страницата преди нов опит.", kind: "error" };
  if (payload.reconciliationRequired === true && payload.originalPreserved === false) return { message: `Качването към хранилището не е започнало, защото записът за възстановяване не беше потвърден${typeof payload.assetId === "string" ? ` (ID ${payload.assetId})` : ""}. Проверете статуса преди повторен опит.`, kind: "pending" };
  if (payload.reconciliationRequired === true && payload.originalPreserved === null) return { message: `Хранилището не потвърди дали оригиналът е записан. Има запис за възстановяване${typeof payload.assetId === "string" ? ` (ID ${payload.assetId})` : ""}; проверете статуса преди повторно качване.`, kind: "pending" };
  if (payload.originalPreserved === true) return { message: `Обработката не завърши. Оригиналът е запазен за проверка${typeof payload.assetId === "string" ? ` (ID ${payload.assetId})` : ""}.`, kind: "pending" };
  if (status === 413 || payload.error === "invalid_media_request") return { message: "Файлът е празен или надхвърля ограничението от 20 MB.", kind: "error" };
  if (typeof payload.message === "string") return { message: `Изображението не беше прието: ${payload.message}`, kind: "error" };
  return { message: "Качването не завърши. Проверете връзката и опитайте отново.", kind: "error" };
}

export function ImageUploadControl({ machineId }: { machineId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<UploadFeedback[]>([]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const files = [...Array.from(inputRef.current?.files ?? []), ...Array.from(cameraRef.current?.files ?? [])];
    if (files.length === 0 || busy) return;
    setBusy(true);
    const outcomes: UploadFeedback[] = [];
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]!;
      setFeedback([{ name: file.name, kind: "pending", message: `Качване и обработка ${index + 1} от ${files.length}…` }]);
      try {
        const body = new FormData();
        body.set("file", file);
        body.set("entityType", "machine");
        body.set("entityId", machineId);
        const response = await fetch("/api/admin/media/upload", { method: "POST", body, credentials: "same-origin" });
        let payload: Record<string, unknown>;
        try {
          payload = await response.json() as Record<string, unknown>;
        } catch {
          outcomes.push({ name: file.name, kind: "error", message: `Сървърът върна неочакван отговор (HTTP ${response.status}). Проверете състоянието преди повторен опит.` });
          setFeedback([...outcomes]);
          continue;
        }
        const result = messageFor(payload, response.status);
        outcomes.push({ name: file.name, ...result });
      } catch {
        outcomes.push({ name: file.name, kind: "error", message: "Връзката се прекъсна. Проверете статуса преди повторно качване." });
      }
      setFeedback([...outcomes]);
    }
    if (inputRef.current) inputRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
    setBusy(false);
    router.refresh();
  }

  return <form className={styles.actions} onSubmit={submit}>
    <label className={styles.field}>Добави едно или повече изображения
      <input ref={inputRef} className={styles.control} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy}/>
    </label>
    <label className={styles.field}>Снимай с телефона
      <input ref={cameraRef} className={styles.control} type="file" accept="image/*" capture="environment" disabled={busy}/>
    </label>
    <p className={styles.muted}>Изберете снимки или използвайте камерата, след което натиснете „Качи избраните изображения“. Обработка в Медийното студио не е необходима.</p>
    <p className={styles.muted}>JPEG, PNG и WebP · до 20 MB и 40 megapixel. Оригиналът остава непроменен; се създават WebP визуализации и миниатюри. GIF и HEIC се отхвърлят без преобразуване.</p>
    <button className={styles.secondary} type="submit" disabled={busy}>{busy ? "Качване…" : "Качи избраните изображения"}</button>
    {feedback.length > 0 && <ul aria-live="polite">{feedback.map((item, index) => <li key={`${item.name}-${index}`}><strong>{item.name}:</strong> {item.message}</li>)}</ul>}
  </form>;
}
