import Nav from "@/components/Nav";
import { sessaoAtual } from "@/lib/auth";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const s = await sessaoAtual();
  return (
    <>
      <Nav nome={s?.nome ?? ""} admin={s?.papel === "admin"} />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-4 md:pb-10 md:pt-6">{children}</main>
    </>
  );
}
