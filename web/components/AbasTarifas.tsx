import Link from "next/link";

/** Sub-abas da seção Tarifas: Mapa | Reajustes | Bandeiras | Tributos. */
export default function AbasTarifas({ ativa }: { ativa: "mapa" | "reajustes" | "bandeiras" | "tributos" }) {
  const aba = (id: string, href: string, rotulo: string) => (
    <Link href={href}
      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition md:px-3.5 ${ativa === id
        ? "bg-[var(--glass-strong)] text-ink shadow-sm ring-1 ring-[var(--line)]" : "text-muted hover:text-ink"}`}>
      {rotulo}
    </Link>
  );
  return (
    <nav className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-[var(--surface-2)] p-1">
      {aba("mapa", "/app", "Mapa")}
      {aba("reajustes", "/app/reajustes", "Reajustes")}
      {aba("bandeiras", "/app/bandeiras", "Bandeiras")}
      {aba("tributos", "/app/tributos", "Tributos")}
    </nav>
  );
}
