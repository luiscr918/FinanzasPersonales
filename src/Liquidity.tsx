import { Droplets, WalletCards } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useFinance } from "./contexts/FinanceContext";
import { calculateLiquidity } from "./lib/liquidity";
import { accountProductLabel, money } from "./types";

export function LiquidityOverview() {
  const { accounts, movements, summary } = useFinance();
  const liquidity = calculateLiquidity(accounts, movements, summary.fixedExpenseCents);
  return (
    <section className="mt-5 flex flex-col justify-between gap-4 rounded-3xl border border-mint/20 bg-mint/[.06] p-5 sm:flex-row sm:items-center" aria-label="Resumen de liquidez">
      <div className="flex items-center gap-4">
        <Droplets className="shrink-0 text-mint" size={24} />
        <div>
          <h2 className="text-sm font-semibold text-white">Tu liquidez hoy</h2>
          <p className="mt-1 text-2xl font-bold text-mint">{money(liquidity.availableCents)}</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">Dinero de retiro libre, descontando la reserva para terceros.</p>
        </div>
      </div>
      <NavLink to="/liquidez" className="btn-ghost">Entender mi liquidez →</NavLink>
    </section>
  );
}

export function LiquidityPage() {
  const { accounts, movements, summary, loading } = useFinance();
  if (loading) return <p role="status" className="text-sm text-slate-400">Calculando tu liquidez…</p>;
  const liquidity = calculateLiquidity(accounts, movements, summary.fixedExpenseCents);
  const metrics = [
    { label: "Liquidez propia disponible", value: money(liquidity.availableCents), detail: "Lo que puedes usar hoy tras reservar el dinero de terceros." },
    { label: "Saldo con retiro restringido", value: money(liquidity.restrictedCents), detail: "Cuentas activas cuyo plazo de retiro todavía no vence." },
    { label: "Dinero prestado, aún no disponible", value: money(summary.loansReceivableCents), detail: "Préstamos por cobrar: forman parte de tu patrimonio, pero no se suman a tu liquidez hasta que te los devuelvan." },
    { label: "Cobertura de gastos fijos", value: liquidity.coverageMonths === null ? "Sin referencia" : `${liquidity.coverageMonths.toLocaleString("es-EC", { maximumFractionDigits: 1 })} meses`, detail: "Liquidez propia ÷ gastos fijos mensuales registrados." },
  ];
  return (
    <>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-mint">Aprende con tu dinero</p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Tu liquidez, sin enredos</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">La liquidez es la facilidad de usar tu dinero cuando lo necesitas. Tener ahorros no siempre significa poder retirarlos hoy.</p>
        </div>
        <NavLink to="/cuentas" className="btn-ghost"><WalletCards size={17} /> Revisar mis cuentas</NavLink>
      </div>
      {!accounts.length && (
        <div className="panel mb-5 p-6">
          <h2 className="font-semibold text-white">Empieza por tus cuentas</h2>
          <p className="my-3 text-sm leading-6 text-slate-400">Registra tus saldos e indica si el retiro es libre o restringido para calcular tu liquidez.</p>
          <NavLink to="/cuentas" className="btn-primary">Agregar cuenta</NavLink>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="panel p-5">
            <h2 className="text-sm text-slate-400">{metric.label}</h2>
            <p className="mt-5 break-words text-2xl font-bold text-white">{metric.value}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{metric.detail}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-400">
        Prestar y recuperar capital no cuenta como gasto ni ingreso. El dinero prestado ya salió del saldo de tus cuentas; no se descuenta otra vez de tu liquidez.{" "}
        <NavLink to="/terceros" className="font-semibold text-mint">Ver préstamos y devoluciones →</NavLink>
      </p>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="panel p-5 sm:p-6">
          <h2 className="font-semibold text-white">De tu saldo a tu liquidez</h2>
          <dl className="mt-5 space-y-4 text-sm">
            {[
              ["Saldo de retiro libre", money(liquidity.accessibleCents)],
              ["− Reserva para dinero de terceros", money(liquidity.thirdPartyReserveCents)],
              ["= Liquidez propia disponible", money(liquidity.availableCents)],
              ["− Un mes de gastos fijos", money(summary.fixedExpenseCents)],
              ["= Margen tras esa reserva", money(liquidity.afterFixedCents)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4">
                <dt className="text-slate-400">{label}</dt>
                <dd className="shrink-0 font-semibold text-white">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-xs leading-5 text-slate-500">Estimación prudente: se reserva todo el saldo neto de terceros porque las transferencias no identifican a quién pertenece cada dólar. Las cuentas inactivas y los retiros aún restringidos quedan fuera del saldo de retiro libre; los saldos negativos de cuentas de retiro libre sí lo reducen.</p>
          {liquidity.shortfallCents > 0 && <p className="mt-3 text-sm leading-6 text-amber-200">Faltan {money(liquidity.shortfallCents)} en el saldo de retiro libre para cubrir la reserva de terceros y los saldos negativos. Por eso tu liquidez disponible se muestra en cero.</p>}
        </section>
        <section className="panel p-5 sm:p-6">
          <h2 className="font-semibold text-white">¿Qué me dice este número?</h2>
          <div className="mt-5 space-y-4 text-sm leading-6 text-slate-400">
            <p>{liquidity.coverageMonths === null
              ? "Registra tus gastos fijos para saber cuántos meses podrías cubrir sin recibir nuevos ingresos. No tener gastos registrados no significa que tu cobertura sea ilimitada."
              : liquidity.coverageMonths < 1
                ? "Tu liquidez actual no alcanza para un mes de los gastos fijos registrados. Puedes usar esta referencia para planificar tu próximo colchón de efectivo."
                : "Tu liquidez cubre al menos un mes de los gastos fijos registrados. Esa cobertura te da margen ante un retraso en tus ingresos."}</p>
            <p>La cobertura solo considera gastos fijos, incluidos los pagos anuales prorrateados. Los gastos variables pueden hacer que el dinero dure menos.</p>
            <p>El margen tras la reserva es un escenario de planificación: aparta un mes completo de gastos fijos, aunque ya hayas pagado parte de ellos. No es una lista de pagos pendientes.</p>
            <NavLink to="/gastos-fijos" className="inline-block font-semibold text-mint">Revisar gastos fijos →</NavLink>
          </div>
        </section>
      </div>
      {accounts.length > 0 && (
        <section className="panel mt-5 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Liquidez por cuenta</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">Saldos antes de descontar la reserva global de terceros. Las restricciones vencidas se consideran disponibles.</p>
          <div className="mt-4 divide-y divide-white/[.06]">
            {liquidity.rows.map(({ account, balanceCents, available }) => (
              <div key={account.id} className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-semibold text-white">{account.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{accountProductLabel(account.product)}{account.bank ? ` · ${account.bank}` : ""}</p>
                </div>
                <div className="sm:text-right">
                  <p className="font-semibold text-white">{money(balanceCents)}</p>
                  <p className={`mt-1 text-xs ${account.active && available ? "text-mint" : "text-amber-200"}`}>
                    {!account.active ? "Inactiva · excluida" : available ? "Retiro libre hoy" : account.withdrawalUntil ? `Restringido hasta ${account.withdrawalUntil.toDate().toLocaleDateString("es-EC")}` : "Retiro restringido · sin fecha registrada"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="mt-5 rounded-3xl border border-violet/20 bg-violet/[.06] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold text-white"><Droplets size={18} className="text-violet" /> Tres conceptos para llevarte</h2>
        <div className="mt-4 grid gap-5 text-sm leading-6 text-slate-400 md:grid-cols-3">
          <p><strong className="text-white">Patrimonio:</strong> tu saldo propio neto de terceros más los préstamos por cobrar. El dinero prestado no está disponible hasta que te lo devuelvan.</p>
          <p><strong className="text-white">Liquidez:</strong> dinero accesible hoy. Un depósito a plazo puede ser tuyo y aun así tener poca liquidez hasta su vencimiento.</p>
          <p><strong className="text-white">Dinero comprometido:</strong> puede ser líquido y estar reservado para una meta. Los objetivos son asignaciones virtuales; aquí no se descuentan automáticamente. Los ingresos esperados tampoco se suman hasta recibirlos.</p>
        </div>
      </section>
    </>
  );
}
