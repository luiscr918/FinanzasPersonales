import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadModule(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const { loanBalance, thirdPartyEffects, canDeleteLoanMovement } = await loadModule("../src/lib/thirdParties.ts");
const { calculateLiquidity } = await loadModule("../src/lib/liquidity.ts");
const movement = (id, type, cents, personId = "ana") => ({
  id, type, personId, accountId: "cash", ...thirdPartyEffects(type, cents),
});

test("lending and collecting capital preserve equity without inflating income, expenses or liquidity", () => {
  const accounts = [{ id: "cash", active: true, product: "cash", openingBalanceCents: 100000 }];
  const movements = [movement("received", "third_party_in", 20000), movement("lent", "loan_out", 30000)];
  const equity = () => accounts[0].openingBalanceCents + movements.reduce((sum, m) => sum + m.accountEffectCents - m.thirdPartyEffectCents, 0) + loanBalance(movements);
  assert.equal(loanBalance(movements), 30000);
  assert.equal(equity(), 100000);
  assert.equal(calculateLiquidity(accounts, movements, 0).availableCents, 70000);
  movements.push(movement("partial", "loan_repayment", 10000));
  assert.equal(loanBalance(movements), 20000);
  assert.equal(equity(), 100000);
  assert.equal(calculateLiquidity(accounts, movements, 0).availableCents, 80000);
  movements.push(movement("final", "loan_repayment", 20000));
  assert.equal(loanBalance(movements), 0);
  assert.equal(equity(), 100000);
  assert.equal(calculateLiquidity(accounts, movements, 0).availableCents, 100000);
  assert.equal(movements.reduce((sum, m) => sum + Math.abs(m.personalEffectCents), 0), 0);
});

test("money owed to a person and loans receivable remain separate, including legacy movements", () => {
  const movements = [
    { personId: "ana", thirdPartyEffectCents: 10000 },
    movement("a", "loan_out", 30000),
    movement("b", "loan_out", 5000, "bea"),
    movement("c", "loan_repayment", 10000),
    movement("d", "third_party_out", 4000),
    movement("e", "third_party_reclassify", 2000),
  ];
  assert.equal(loanBalance(movements, "ana"), 20000);
  assert.equal(loanBalance(movements, "bea"), 5000);
  assert.equal(loanBalance(movements), 25000);
  assert.equal(movements.reduce((sum, m) => sum + m.thirdPartyEffectCents, 0), 8000);
  assert.equal(movements.at(-1).accountEffectCents, 0);
});

test("deleting a loan cannot leave its repayments as a negative receivable", () => {
  const movements = [movement("lent", "loan_out", 30000), movement("paid", "loan_repayment", 10000)];
  assert.equal(canDeleteLoanMovement(movements, "lent"), false);
  assert.equal(canDeleteLoanMovement(movements, "paid"), true);
  const withoutPayment = movements.filter((m) => m.id !== "paid");
  assert.equal(canDeleteLoanMovement(withoutPayment, "lent"), true);
  assert.equal(loanBalance(withoutPayment.filter((m) => m.id !== "lent")), 0);
});

test("invalid monetary values are rejected before creating effects", () => {
  for (const value of [0, -100, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => thirdPartyEffects("loan_out", value), /monto válido/);
  }
});
