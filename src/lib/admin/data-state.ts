export type AdminDataState<T> =
  | { kind: "ready"; value: T }
  | { kind: "loading" }
  | { kind: "empty"; message?: string }
  | { kind: "unavailable"; message?: string }
  | { kind: "error"; message?: string }
  | { kind: "permission_denied"; message?: string }
  | { kind: "not_implemented"; message?: string };

export function countDataState(count: number | null, errorCode?: string | null): AdminDataState<number> {
  if (errorCode === "42501" || errorCode === "PGRST301" || errorCode === "401" || errorCode === "403") return { kind: "permission_denied" };
  if (errorCode) return { kind: "error" };
  if (count === null || !Number.isSafeInteger(count) || count < 0) return { kind: "unavailable" };
  return { kind: "ready", value: count };
}

export function stateLabel(state: AdminDataState<unknown>): string {
  switch (state.kind) {
    case "ready": return "Налични данни";
    case "loading": return "Зареждане";
    case "empty": return "Няма записи";
    case "unavailable": return "Недостъпно";
    case "error": return "Грешка при зареждане";
    case "permission_denied": return "Нямате разрешение";
    case "not_implemented": return "Предстои реализация";
  }
}
