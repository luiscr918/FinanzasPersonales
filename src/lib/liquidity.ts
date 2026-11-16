import type { Account, Movement } from "../types";

export function calculateLiquidity(
  accounts: Account[],
  movements: Movement[],
  fixedExpenseCents: number,
  now = new Date(),
) {
  const effects = new Map<string, number>();
  let thirdPartyCents = 0;
  for (const movement of movements) {
    if (movement.accountId) {
      effects.set(
        movement.accountId,
        (effects.get(movement.accountId) ?? 0) + movement.accountEffectCents,
      );
    }
    thirdPartyCents += movement.thirdPartyEffectCents;
  }
  const rows = accounts.map((account) => {
    const restricted = account.withdrawalMode === "restricted" ||
      (account.product === "term_deposit" && account.withdrawalMode !== "free");
    const available = !restricted || Boolean(
      account.withdrawalUntil && account.withdrawalUntil.toDate() <= now,
    );
    return {
      account,
      balanceCents: account.openingBalanceCents + (effects.get(account.id) ?? 0),
      available,
    };
  });
  const activeRows = rows.filter(({ account }) => account.active);
  const accessibleCents = activeRows
    .filter((row) => row.available)
    .reduce((sum, row) => sum + row.balanceCents, 0);
  const restrictedCents = activeRows
    .filter((row) => !row.available)
    .reduce((sum, row) => sum + row.balanceCents, 0);
  const thirdPartyReserveCents = Math.max(0, thirdPartyCents);
  const netCents = accessibleCents - thirdPartyReserveCents;
  const availableCents = Math.max(0, netCents);
  return {
    rows,
    accessibleCents,
    restrictedCents,
    thirdPartyReserveCents,
    availableCents,
    shortfallCents: Math.max(0, -netCents),
    afterFixedCents: availableCents - fixedExpenseCents,
    coverageMonths: fixedExpenseCents > 0 ? availableCents / fixedExpenseCents : null,
  };
}
