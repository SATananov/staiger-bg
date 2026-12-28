import "./admin-interactions.css";
import {RentalWindowHost} from "./ui/rental-window-host";
import {WindowDock} from "./ui/window-dock";
import { getAdminLocale } from "@/lib/admin/admin-locale-server";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const metadata: Metadata = {
  title: { default: "Служебен достъп | STAIGER BG", template: "%s | STAIGER BG" },
  robots: { index: false, follow: false, noarchive: true },
};

export default async function AdminRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang={await getAdminLocale()}><body data-admin-ui="">{children}<RentalWindowHost /><WindowDock /></body></html>;
}
