const labels: Record<string, string> = {
  undetermined: "Не е определено",
  unknown: "Не е определено",
  operational: "Работоспособна",
  maintenance: "За профилактика / В сервиз",
  retired: "Изведена от употреба",
  unverified: "Непроверена",
  provisional: "Временна",
  confirmed: "Потвърдена",
  disputed: "Спорна",
  draft: "Чернова",
  in_review: "За преглед",
  approved: "Одобрена",
  rejected: "Отхвърлена",
  published: "Публикувана",
  archived: "Свалена от публикация",
  withdrawn: "Оттеглена",
  available: "Налична",
  reserved: "Резервирана",
  rented: "Наета",
  unavailable: "Неналична",
  sold: "Продадена",
  length: "Дължина",
  width: "Ширина",
  height: "Височина",
  depth: "Дълбочина",
};

export function machineLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return labels[value.toLowerCase()] ?? value;
}
