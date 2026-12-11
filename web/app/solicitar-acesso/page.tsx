import type { Metadata } from "next";
import { FormSolicitacao } from "@/components/FormAuth";
import TelaAuth from "@/components/TelaAuth";

export const metadata: Metadata = { title: "Solicitar acesso" };

export default function PaginaSolicitacao() {
  return (
    <TelaAuth titulo="Solicitar acesso"
              subtitulo="Preencha seus dados. O acesso é liberado após aprovação do administrador.">
      <FormSolicitacao />
    </TelaAuth>
  );
}
