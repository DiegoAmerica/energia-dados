import Link from "next/link";

/** Sub-abas da seção Tarifas: Mapa | Reajustes. */
export default function AbasTarifas({ ativa }: { ativa: "mapa" | "reajustes" }) {
  const aba = (id: string, href: string, rotulo: string) => (
    <Link href={href} prefetch={false}
      className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${ativa === id
        ? "bg-[var(--glass-strong)] text-ink shadow-sm ring-1 ring-[var(--line)]" : "text-muted hover:text-ink"}`}>
      {rotulo}
    </Link>
  );
  return (
    <nav className="inline-flex gap-1 rounded-xl border border-line bg-[var(--surface-2)] p-1">
      {aba("mapa", "/app", "Mapa de tarifas")}
      {aba("reajustes", "/app/reajustes", "Reajustes")}
    </nav>
  );
}
