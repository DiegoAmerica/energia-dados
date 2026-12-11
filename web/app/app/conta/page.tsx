import Link from "next/link";
import type { Metadata } from "next";
import FormSenha from "@/components/FormSenha";
import { exigirUsuario } from "@/lib/auth";
import { dataHora } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Minha conta" };

export default async function PaginaConta({ searchParams }: { searchParams: Promise<{ trocar?: string }> }) {
  const u = await exigirUsuario("/app/conta");
  const { trocar } = await searchParams;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Minha conta</h1>
      {(trocar || u.trocar_senha) && (
        <p className="rounded-xl border border-ambar/30 bg-ambar/10 px-4 py-3 text-sm text-ambar">
          Você entrou com uma senha temporária. Crie sua própria senha para continuar.
        </p>
      )}
      <section className="cartao p-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Nome</dt><dd>{u.nome}</dd>
          <dt className="text-muted">E-mail</dt><dd>{u.email}</dd>
          {u.empresa && <><dt className="text-muted">Empresa</dt><dd>{u.empresa}</dd></>}
          <dt className="text-muted">Perfil</dt><dd>{u.papel === "admin" ? "Administrador" : "Usuário"}</dd>
          <dt className="text-muted">Desde</dt><dd>{dataHora(u.criado_em, true)}</dd>
          <dt className="text-muted">Termos</dt>
          <dd>{u.termos_aceite_em ? `aceitos em ${dataHora(u.termos_aceite_em, true)}` : "—"} ·{" "}
            <Link href="/termos" className="text-azul-claro hover:underline">Termos de Uso</Link> ·{" "}
            <Link href="/privacidade" className="text-azul-claro hover:underline">Privacidade</Link></dd>
        </dl>
      </section>
      <section className="cartao p-5">
        <h2 className="mb-4 font-semibold">Alterar senha</h2>
        <FormSenha />
      </section>
      <a href="/sair" className="btn-ghost w-full">Sair</a>
    </div>
  );
}
