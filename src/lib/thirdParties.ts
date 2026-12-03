import type { Movement } from "../types";

export type ThirdPartyOperation =
  | "third_party_in"
  | "third_party_out"
  | "third_party_reclassify"
  | "loan_out"
  | "loan_repayment";

export function loanBalance(movements: Movement[], personId?: string) {
  return movements.reduce((sum, movement) =>
    personId === undefined || movement.personId === personId
      ? sum + (movement.loanEffectCents ?? 0)
      : sum, 0);
}

export function canDeleteLoanMovement(movements: Movement[], id: string) {
  const movement = movements.find((item) => item.id === id);
  return movement?.type !== "loan_out" || !movement.personId ||
    loanBalance(movements, movement.personId) >= (movement.loanEffectCents ?? 0);
}

export function thirdPartyEffects(operation: ThirdPartyOperation, cents: number) {
  if (!Number.isSafeInteger(cents) || cents <= 0)
    throw new Error("Escribe un monto válido mayor a cero.");
  const loan = operation === "loan_out" || operation === "loan_repayment";
  const sign = operation === "third_party_out" || operation === "loan_out" ? -1 : 1;
  return {
    accountEffectCents: operation === "third_party_reclassify" ? 0 : cents * sign,
    personalEffectCents: 0,
    thirdPartyEffectCents: loan ? 0 : cents * sign,
    loanEffectCents: loan ? -cents * sign : 0,
  };
}
