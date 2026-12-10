"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { safeAdminReturnPath } from "@/lib/admin/permissions";
import { normalizeTotpQrDataUri } from "./totp-qr";
import styles from "./admin.module.css";

/* eslint-disable @next/next/no-img-element -- Supabase emits an SVG data URI rejected by Next Image. */
export function MfaEnrollForm({ nextPath = "/admin" }: { nextPath?: string }) {
  const router = useRouter();
  const [factor, setFactor] = useState<{ id: string; qr: string | null; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const clearFactor = async (factorId: string) => {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) throw error;
  };
  const begin = async () => {
    setBusy(true); setMessage("");
    let stage: "factors" | "cleanup" | "enroll" | "response" | "qr" = "factors";
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      if (factors.totp.some((candidate: { status: string }) => candidate.status === "verified")) {
        setMessage("MFA вече е настроена. Презаредете страницата, за да продължите.");
        return;
      }
      // Supabase does not expose a secret again for an interrupted enrollment.
      // Remove only this account's unverified factors before creating a fresh one.
      stage = "cleanup";
      for (const candidate of factors.totp.filter((item: { status: string }) => item.status === "unverified")) {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: candidate.id });
        if (error) throw error;
      }
      stage = "enroll";
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "STAIGER BG staff" });
      stage = "response";
      if (error || !data?.totp?.qr_code || !data?.id || !data?.totp?.secret) throw error ?? new Error("Enrollment unavailable");
      stage = "qr";
      const qr = normalizeTotpQrDataUri(data.totp.qr_code);
      setFactor({ id: data.id, qr, secret: data.totp.secret });
      if (!qr) setMessage("QR изображението не може да се покаже. Използвайте тайния ключ или започнете настройката отново.");
    } catch {
      const stageMessage = {
        factors: "Неуспешна проверка на MFA факторите. Опитайте отново.",
        cleanup: "Неуспешно прекъсване на предишната непотвърдена настройка.",
        enroll: "Сървърът не успя да започне TOTP настройката.",
        response: "TOTP факторът е създаден, но отговорът му е непълен.",
        qr: "TOTP факторът е създаден, но QR кодът не можа да се подготви. Тайният ключ остава достъпен за ръчно въвеждане.",
      } as const;
      setMessage(stageMessage[stage]);
    }
    finally { setBusy(false); }
  };
  const restart = async () => {
    if (!factor) return;
    setBusy(true); setMessage("");
    try { await clearFactor(factor.id); setFactor(null); setCode(""); }
    catch { setMessage("Настройката не беше прекъсната. Опитайте отново."); }
    finally { setBusy(false); }
  };
  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!factor || !/^\d{6,8}$/.test(code)) { setMessage("Въведете текущия код от приложението за удостоверяване."); return; }
    setBusy(true); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (challengeError || !challenge?.id) throw challengeError ?? new Error("Challenge unavailable");
      const { error } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code });
      if (error) throw error;
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || assurance.currentLevel !== "aal2") throw assuranceError ?? new Error("MFA verification did not raise assurance");
      router.replace(safeAdminReturnPath(nextPath)); router.refresh();
    } catch { setMessage("Кодът не беше потвърден. Проверете часовника и опитайте отново."); }
    finally { setBusy(false); }
  };
  return <div>
    {!factor ? <button className={styles.button} type="button" onClick={begin} disabled={busy}>{busy ? "Моля, изчакайте…" : "Настройване на TOTP MFA"}</button> : <>
      <p className={styles.muted}>Сканирайте QR кода с приложение за TOTP. Тайният ключ се показва само за тази настройка; запазете го в защитен мениджър и не го изпращайте.</p>
      {factor.qr ? <img className={styles.qr} src={factor.qr} width={280} height={280} alt="QR код за настройване на TOTP MFA" onError={() => { setFactor((current) => current ? { ...current, qr: null } : null); setMessage("QR изображението не може да се покаже. Въведете тайния ключ ръчно или започнете настройката отново."); }} /> : <p className={styles.notice} role="alert">QR изображението не е налично. Можете да въведете тайния ключ ръчно.</p>}
      <code className={styles.secret}>{factor.secret}</code>
      <button className={styles.secondary} type="button" onClick={restart} disabled={busy}>Прекъсване и нова настройка</button>
      <form className={styles.form} onSubmit={verify}>
        <label className={styles.field}>Еднократен код<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,8}" value={code} onChange={(event) => setCode(event.target.value)} required /></label>
        <button className={styles.button} disabled={busy} type="submit">Потвърждаване и включване</button>
      </form>
    </>}
    {message && <p className={styles.notice} role="status">{message}</p>}
  </div>;
}

export function MfaChallengeForm({ nextPath = "/admin" }: { nextPath?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6,8}$/.test(code)) { setMessage("Въведете текущия TOTP код."); return; }
    setBusy(true); setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: list, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      const factor = list.totp.find((candidate: { status: string }) => candidate.status === "verified");
      if (!factor) { router.replace("/admin/mfa/enroll"); return; }
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (challengeError || !challenge?.id) throw challengeError ?? new Error("Challenge unavailable");
      const { error } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code });
      if (error) throw error;
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || assurance.currentLevel !== "aal2") throw assuranceError ?? new Error("MFA assurance unavailable");
      router.replace(safeAdminReturnPath(nextPath)); router.refresh();
    } catch { setMessage("Кодът не беше потвърден. Опитайте отново."); }
    finally { setBusy(false); }
  };
  return <form className={styles.form} onSubmit={verify}>
    <label className={styles.field}>Еднократен код<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,8}" value={code} onChange={(event) => setCode(event.target.value)} required /></label>
    <button className={styles.button} disabled={busy} type="submit">Потвърждаване</button>
    {message && <p className={styles.notice} role="status">{message}</p>}
  </form>;
}
