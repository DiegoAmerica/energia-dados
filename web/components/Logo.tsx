import { BRAND } from "@/lib/brand";

/** Raio sobre quadrado arredondado em degradê azul → ciano. */
export function LogoMarca({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" className="shrink-0" role="img" aria-label={BRAND.nome}>
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3987e5" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#logo-g)" />
      <path d="M36 9 17 36h12l-3 19 21-29H35z" fill="#ffffff" />
    </svg>
  );
}

export function Logo({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMarca tamanho={tamanho} />
      <span className="font-bold tracking-tight" style={{ fontSize: tamanho * 0.56 }}>{BRAND.nome}</span>
    </span>
  );
}
