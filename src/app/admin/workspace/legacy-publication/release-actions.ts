"use server";

type FormResult = { status: "idle" | "pass" | "error"; message: string };

export async function publishLegacyAction(_previous: unknown, _formData: FormData): Promise<FormResult> {
  void _previous;
  void _formData;
  return { status: "error" as const, message: "Старата публикация е изключена." };
}

export async function withdrawLegacyAction(_previous: unknown, _formData: FormData): Promise<FormResult> {
  void _previous;
  void _formData;
  return { status: "error" as const, message: "Старата публикация е изключена." };
}