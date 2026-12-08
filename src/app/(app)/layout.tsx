import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { obterSessao } from "@/features/sessao/sessao";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  const sidebarAberta = (await cookies()).get("sidebar_state")?.value !== "false";
  return (
    <AppShell sidebarAberta={sidebarAberta} sessao={{ id: sessao.id, nome: sessao.nome, papel: sessao.papel, exercicio: sessao.exercicio }}>
      {children}
    </AppShell>
  );
}
