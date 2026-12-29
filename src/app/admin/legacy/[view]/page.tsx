import { redirect } from "next/navigation";

export default function LegacyViewPage() {
  redirect("/admin");
}