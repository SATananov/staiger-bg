"use client";
import { useEffect } from "react";

export function StaffHeartbeat() {
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function touch() {
      if (document.visibilityState !== "visible" || pending) return;
      pending = true;
      try {
        await fetch("/api/admin/activity/touch",{method:"POST",cache:"no-store",signal:controller.signal});
      } catch { /* Activity is optional; do not interrupt work. */ }
      finally { pending = false; }
    }
    void touch();
    const timer = window.setInterval(touch,60000);
    document.addEventListener("visibilitychange",touch);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange",touch); };
  },[]);
  return null;
}
