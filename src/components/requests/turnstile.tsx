"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Locale } from "@/config/locales";
import type { TurnstileAction } from "@/lib/turnstile/verify";

type WidgetApi = {
  render: (element: HTMLElement, options: {
    sitekey: string; action: string; language: string; size: "flexible" | "compact";
    callback: (token: string) => void; "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: WidgetApi } }

const compactQuery = "(max-width: 380px)";
const subscribeCompact = (callback: () => void) => {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};
const getCompact = () => window.matchMedia(compactQuery).matches;
const getServerCompact = () => false;

let loading: Promise<WidgetApi> | undefined;
function loadWidget(): Promise<WidgetApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) loading = new Promise<WidgetApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error("Widget unavailable"));
    script.onerror = () => { script.remove(); reject(new Error("Widget unavailable")); };
    document.head.appendChild(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

const copy = {
  bg: { label: "Проверка за сигурност", retry: "Проверката е изтекла или не е успешна. Опитайте отново.", unavailable: "Проверката за сигурност не е достъпна. Презаредете страницата." },
  en: { label: "Security verification", retry: "Verification expired or failed. Please try again.", unavailable: "Security verification is unavailable. Reload the page." },
  el: { label: "Έλεγχος ασφαλείας", retry: "Ο έλεγχος έληξε ή απέτυχε. Δοκιμάστε ξανά.", unavailable: "Ο έλεγχος δεν είναι διαθέσιμος. Ανανεώστε τη σελίδα." },
  sr: { label: "Bezbednosna provera", retry: "Provera je istekla ili nije uspela. Pokušajte ponovo.", unavailable: "Provera nije dostupna. Osvežite stranicu." },
};

export function useTurnstile() {
  const [token, setToken] = useState("");
  const [generation, setGeneration] = useState(0);
  const reset = () => { setToken(""); setGeneration(n => n + 1); };
  return { token, setToken, generation, reset };
}

export function Turnstile({ locale, action, generation, onToken, retry }: {
  locale: Locale; action: TurnstileAction; generation: number; onToken: (token: string) => void; retry: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const compact = useSyncExternalStore(subscribeCompact, getCompact, getServerCompact);
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [state, setState] = useState<"ready" | "retry" | "unavailable">(sitekey ? "ready" : "unavailable");
  useEffect(() => {
    let cancelled = false;
    let widget: string | undefined;
    let api: WidgetApi | undefined;
    if (!sitekey) return;
    loadWidget().then(loaded => {
      if (cancelled || !element.current) return;
      setState("ready");
      api = loaded;
      widget = loaded.render(element.current, { sitekey, action, language: locale, size: compact ? "compact" : "flexible",
        callback: token => { onToken(token); setState("ready"); },
        "expired-callback": () => { onToken(""); setState("retry"); },
        "error-callback": () => { onToken(""); setState("unavailable"); },
      });
    }).catch(() => { if (!cancelled) setState("unavailable"); });
    return () => { cancelled = true; if (widget && api) api.remove(widget); };
  }, [sitekey, action, locale, generation, onToken, compact]);
  return <div style={{ minWidth: 0, width: "100%", gridColumn: "1 / -1" }} aria-label={copy[locale].label}>
    <div ref={element} />
    {state !== "ready" && <p role="status">{copy[locale][state]}</p>}
    {retry && state === "ready" && <p role="status">{copy[locale].retry}</p>}
  </div>;
}
