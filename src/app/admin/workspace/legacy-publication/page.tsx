import { redirect } from "next/navigation";

export default function LegacyPublicationPage() {
  redirect("/admin");
}