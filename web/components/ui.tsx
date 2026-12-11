export function Kpi({ rotulo, valor, sub, cor }: {
  rotulo: string; valor: string; sub?: string; cor?: string;
}) {
  return (
    <div className="cartao px-3 py-3">
      <p className="rotulo truncate">{rotulo}</p>
      <p className="mt-0.5 text-xl font-semibold leading-tight num md:text-2xl" style={cor ? { color: cor } : undefined}>
        {valor}
      </p>
      {sub && <p className="truncate text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

export function Vazio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="cartao px-6 py-12 text-center">
      <p className="font-semibold">{titulo}</p>
      <p className="mt-1 text-sm text-gray-500">{texto}</p>
    </div>
  );
}
