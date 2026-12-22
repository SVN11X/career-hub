export type CertificationCost = "paid" | "free";

export const CERT_COST_OPTIONS: { value: CertificationCost | ""; label: string }[] = [
  { value: "", label: "Sin definir" },
  { value: "paid", label: "Pagada" },
  { value: "free", label: "Gratuita" },
];

export function certificationCostLabel(cost: CertificationCost | null | undefined): string | null {
  if (cost === "paid") return "Pagada";
  if (cost === "free") return "Gratuita";
  return null;
}

export function hideFreeCertifications<T extends { cost?: CertificationCost | null }>(
  items: T[],
): T[] {
  return items.filter((item) => item.cost !== "free");
}
