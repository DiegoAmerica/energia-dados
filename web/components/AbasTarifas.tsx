import Link from "next/link";

/** Sub-abas da seção Tarifas: Mapa | Reajustes | Bandeiras. */
export default function AbasTarifas({ ativa }: { ativa: "mapa" | "reajustes" | "bandeiras" }) {
  const aba = (id: string, href: string, rotulo: string) => (
    <Link href={href}
      className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${ativa === id
        ? "bg-[var(--glass-strong)] text-ink shadow-sm ring-1 ring-[var(--line)]" : "text-muted hover:text-ink"}`}>
      {rotulo}
    </Link>
  );
  return (
    <nav className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-[var(--surface-2)] p-1">
      {aba("mapa", "/app", "Mapa de tarifas")}
      {aba("reajustes", "/app/reajustes", "Reajustes")}
      {aba("bandeiras", "/app/bandeiras", "Bandeiras")}
    </nav>
  );
}
