import { lerPaginacao } from "@/components/comum/paginacao";
import { exigirPagina } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { AuditoriaView } from "@/features/admin/auditoria-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaAdminAuditoria({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirPagina("auditoria");
  const sp = await searchParams;
  const supabase = await createClient();
  const { pagina, porPagina, de: rangeDe, ate: rangeAte } = lerPaginacao(sp);

  const tabela = str(sp.tabela);
  const acao = str(sp.acao) as "INSERT" | "UPDATE" | "DELETE" | "";
  const usuario = str(sp.usuario);
  const registro = str(sp.registro).trim();
  const de = str(sp.de);
  const ate = str(sp.ate);

  let q = supabase.from("vw_auditoria").select("*", { count: "exact" });
  if (tabela) q = q.eq("tabela", tabela);
  if (acao) q = q.eq("acao", acao);
  if (usuario) q = q.eq("usuario_id", usuario);
  if (registro && /^[0-9a-f-]{36}$/i.test(registro)) q = q.eq("registro_id", registro);
  if (de) q = q.gte("created_at", `${de}T00:00:00-03:00`);
  if (ate) q = q.lte("created_at", `${ate}T23:59:59-03:00`);

  const [{ data, count }, usuariosRes] = await Promise.all([
    q.order("created_at", { ascending: false }).order("id", { ascending: false }).range(rangeDe, rangeAte),
    supabase.rpc("listar_usuarios"),
  ]);

  return (
    <AuditoriaView
      itens={data ?? []}
      total={count ?? 0}
      pagina={pagina}
      porPagina={porPagina}
      usuarios={usuariosRes.data ?? []}
      filtros={{ tabela, acao, usuario, registro, de, ate }}
    />
  );
}
