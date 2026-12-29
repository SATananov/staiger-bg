"use server";

type FormResult = { status: "idle" | "pass" | "error"; message: string };

export async function rehearseLegacyAction(_previous: unknown, _formData: FormData): Promise<FormResult> {
  void _previous;
  void _formData;
  return { status: "error" as const, message: "Старият импорт е изключен." };
}