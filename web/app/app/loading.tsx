// Mostrado na hora em que se troca de aba, enquanto os dados chegam.
export default function Carregando() {
  const bloco = "animate-pulse rounded-xl bg-[var(--surface-2)]";
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Carregando">
      <div className="space-y-2">
        <div className={`${bloco} h-7 w-56`} />
        <div className={`${bloco} h-4 w-40`} />
      </div>
      <div className="cartao space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className={`${bloco} h-8 w-24 rounded-full`} />)}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`cartao ${bloco} h-72`} />
        <div className={`cartao ${bloco} h-72`} />
      </div>
    </div>
  );
}
