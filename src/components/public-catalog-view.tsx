"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { Locale } from "@/config/locales";
import { parsePublicCatalogView, publicCatalogViewCopy, publicCatalogViewKey, publicCatalogViews, type PublicCatalogView as ViewMode } from "@/services/public-catalog-view";

const changeEvent = "staiger:public-catalog-view";
let volatileView: ViewMode | undefined;
function snapshot(): ViewMode {
  if (volatileView !== undefined) return volatileView;
  try { return parsePublicCatalogView(window.localStorage.getItem(publicCatalogViewKey)); }
  catch { return "cards"; }
}
function serverSnapshot(): ViewMode { return "cards"; }
function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === publicCatalogViewKey || event.key === null) { volatileView = undefined; notify(); }
  }
  window.addEventListener(changeEvent, notify);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(changeEvent, notify); window.removeEventListener("storage", onStorage); };
}
function selectView(view: ViewMode) {
  try { window.localStorage.setItem(publicCatalogViewKey, view); volatileView = undefined; }
  catch { volatileView = view; }
  window.dispatchEvent(new Event(changeEvent));
}

function ViewIcon({ mode }: { mode: ViewMode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {mode === "cards" ? <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></> : mode === "list" ? <><rect x="3" y="4" width="5" height="6" rx="1"/><rect x="3" y="14" width="5" height="6" rx="1"/><path d="M12 5h9M12 9h6M12 15h9M12 19h6"/></> : <><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M3 14.5h18M10 9v11"/></>}
  </svg>;
}

export function PublicCatalogView({ locale, children, table }: { locale: Locale; children: ReactNode; table: ReactNode }) {
  const mode = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const copy = publicCatalogViewCopy[locale];
  return <div className="public-catalog-view" data-catalog-view={mode}>
    <div className="public-view-toolbar">
      <div className="public-view-switch" role="group" aria-label={copy.view}>
        <span className="public-view-label" aria-hidden="true">{copy.view}</span>
        {publicCatalogViews.map(view => <button key={view} type="button" title={copy[view]} aria-label={copy[view]} aria-pressed={mode === view} onClick={() => selectView(view)}><ViewIcon mode={view}/><span>{copy[view]}</span></button>)}
      </div>
    </div>
    {mode === "table" ? table : children}
  </div>;
}
