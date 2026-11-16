import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/liquidity.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { calculateLiquidity } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const now = new Date("2026-11-15T12:00:00Z");
const account = (id, balance, extra = {}) => ({
  id, openingBalanceCents: balance, active: true, product: "standard_savings", ...extra,
});
const movement = (accountId, effect, thirdPartyEffectCents = 0) => ({
  accountId, accountEffectCents: effect, thirdPartyEffectCents,
});
const date = (value) => ({ toDate: () => new Date(value) });

test("subtracts third-party funds from accessible balances and calculates coverage", () => {
  const result = calculateLiquidity([account("cash", 100000)], [movement("cash", 20000, 20000)], 25000, now);
  assert.equal(result.accessibleCents, 120000);
  assert.equal(result.availableCents, 100000);
  assert.equal(result.coverageMonths, 4);
  assert.equal(result.afterFixedCents, 75000);
});

test("excludes restricted and inactive accounts, including legacy term deposits", () => {
  const result = calculateLiquidity([
    account("free", 10000),
    account("locked", 20000, { withdrawalMode: "restricted", withdrawalUntil: date("2026-12-01") }),
    account("term", 30000, { product: "term_deposit" }),
    account("inactive", 40000, { active: false }),
  ], [], 0, now);
  assert.equal(result.availableCents, 10000);
  assert.equal(result.restrictedCents, 50000);
  assert.equal(result.rows.length, 4);
});

test("releases restrictions at maturity and respects explicitly free withdrawals", () => {
  const result = calculateLiquidity([
    account("mature", 10000, { withdrawalMode: "restricted", withdrawalUntil: date(now) }),
    account("free-term", 20000, { product: "term_deposit", withdrawalMode: "free" }),
  ], [], 0, now);
  assert.equal(result.availableCents, 30000);
  assert.equal(result.restrictedCents, 0);
});

test("transfers to restricted accounts reduce liquidity without changing total balances", () => {
  const result = calculateLiquidity([
    account("free", 100000), account("locked", 0, { withdrawalMode: "restricted" }),
  ], [movement("free", -40000), movement("locked", 40000)], 0, now);
  assert.equal(result.availableCents, 60000);
  assert.equal(result.accessibleCents + result.restrictedCents, 100000);
});

test("negative balances reduce liquidity and shortfalls never produce spendable cash", () => {
  const result = calculateLiquidity([
    account("free", 10000), account("overdrawn", -5000),
  ], [movement("free", 0, 20000)], 10000, now);
  assert.equal(result.accessibleCents, 5000);
  assert.equal(result.availableCents, 0);
  assert.equal(result.shortfallCents, 15000);
  assert.equal(result.afterFixedCents, -10000);
});

test("empty data has no coverage estimate and negative third-party totals do not inflate liquidity", () => {
  const empty = calculateLiquidity([], [], 0, now);
  assert.equal(empty.availableCents, 0);
  assert.equal(empty.coverageMonths, null);
  const result = calculateLiquidity([account("free", 10000)], [movement("free", 0, -5000)], 0, now);
  assert.equal(result.availableCents, 10000);
  assert.equal(result.thirdPartyReserveCents, 0);
});
