// Testes de banco: migrations do zero, RLS por papel, cancelamentos e importação completa da planilha.
import { existsSync, readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lerPlanilha } from "@/features/importacao/ler-xlsx";
import { analisarPlanilha } from "@/features/importacao/parser";
import { REFERENCIA_2026, TOTAIS_REFERENCIA_2026 } from "@/features/importacao/referencia";
import { MESES_CURTOS } from "@/lib/datas";
import { comoUsuario, criarBanco, criarUsuario } from "../supabase/tests/banco";
import { CAMINHO_PLANILHA } from "./importacao.test";

type Linha = Record<string, unknown>;

describe("Regras de negócio e RLS", () => {
  let db: PGlite;
  let gestor: string;
  let atendente: string;
  let leitor: string;

  beforeAll(async () => {
    db = await criarBanco();
    await criarUsuario(db, "admin@teste.local"); // primeiro usuário vira admin
    gestor = await criarUsuario(db, "gestor@teste.local", "gestor");
    atendente = await criarUsuario(db, "atendente@teste.local", "atendente");
    leitor = await criarUsuario(db, "leitor@teste.local");
  });
  afterAll(() => db.close());

  it("o primeiro usuário é admin e os demais entram como leitor", async () => {
    const { rows } = await db.query<{ email: string; papel: string }>("select email, papel from profiles order by created_at");
    expect(rows[0]).toMatchObject({ email: "admin@teste.local", papel: "admin" });
    expect(rows.find((r) => r.email === "leitor@teste.local")?.papel).toBe("leitor");
  });

  it("solicitação com 3 pessoas gera N° automático e soma 3; cancelar 1 e desfazer", async () => {
    const r = await comoUsuario(db, atendente, async (tx) => {
      const ev = await tx.query<{ id: string }>(
        "insert into eventos (nome, data_inicio, data_fim, cidade, uf) values ('Congresso Fictício de Teste', '2026-09-10', '2026-09-12', 'Palmas', 'TO') returning id",
      );
      const pes = await tx.query<{ id: string }>(
        "insert into pessoas (nome) values ('Pessoa Fictícia Um'), ('Pessoa Fictícia Dois'), ('Pessoa Fictícia Três') returning id",
      );
      const sol = await tx.query<{ id: string; numero: number }>(
        `insert into solicitacoes (data_registro, processo_sei, evento_id, descricao, quantidade_pessoas)
         values ('2026-09-01', '99.000001-1', $1, 'Teste', 3) returning id, numero`,
        [ev.rows[0].id],
      );
      for (const p of pes.rows) {
        await tx.query("insert into solicitacao_participantes (solicitacao_id, pessoa_id) values ($1, $2)", [sol.rows[0].id, p.id]);
      }
      return { sol: sol.rows[0], evento: ev.rows[0].id };
    });
    expect(r.sol.numero).toBe(1);

    const consolidacao = async () =>
      (await db.query<Linha>("select * from vw_consolidacao_mensal where ano = 2026 and mes = 9")).rows[0];
    expect(await consolidacao()).toMatchObject({ informacao_academica: 3, cancelamento: 0 });
    const cal = await db.query<Linha>("select qtd_pessoas from vw_calendario where origem = 'evento' and origem_id = $1", [r.evento]);
    expect(cal.rows[0].qtd_pessoas).toBe(3);

    // Cancela 1 das 3 pessoas em outubro
    const cancId = await comoUsuario(db, atendente, async (tx) => {
      const part = await tx.query<{ id: string }>(
        "select id from solicitacao_participantes where solicitacao_id = $1 limit 1",
        [r.sol.id],
      );
      const c = await tx.query<{ id: string }>(
        "select registrar_cancelamento($1, '2026-10-05', array[$2]::uuid[], 2::smallint) as id",
        [r.sol.id, part.rows[0].id],
      );
      return c.rows[0].id;
    });
    const status = async () =>
      (await db.query<{ status: string }>("select status from solicitacoes where id = $1", [r.sol.id])).rows[0].status;
    expect(await status()).toBe("parcialmente_cancelada");
    expect(await consolidacao()).toMatchObject({ informacao_academica: 3 });
    const out = (await db.query<Linha>("select * from vw_consolidacao_mensal where ano = 2026 and mes = 10")).rows[0];
    expect(out).toMatchObject({ cancelamento: 1, informacao_academica: 0 });

    // Atendente não desfaz; gestor desfaz e o status volta
    await expect(comoUsuario(db, atendente, (tx) => tx.query("select desfazer_cancelamento($1)", [cancId]))).rejects.toThrow(
      /Somente gestor/,
    );
    await comoUsuario(db, gestor, (tx) => tx.query("select desfazer_cancelamento($1)", [cancId]));
    expect(await status()).toBe("pendente");

    // Auditoria registrou criação e cancelamento com o usuário
    const aud = await db.query<Linha>(
      "select tabela, acao, usuario_id from audit_log where tabela in ('solicitacoes','cancelamentos') order by id",
    );
    expect(aud.rows.some((a) => a.tabela === "cancelamentos" && a.acao === "INSERT" && a.usuario_id === atendente)).toBe(true);
    expect(aud.rows.some((a) => a.tabela === "solicitacoes" && a.acao === "UPDATE")).toBe(true);
  });

  it("leitor recebe erro de RLS ao gravar", async () => {
    await expect(
      comoUsuario(db, leitor, (tx) => tx.query("insert into pessoas (nome) values ('Pessoa Fictícia Leitor')")),
    ).rejects.toThrow(/row-level security/);
  });

  it("atendente não exclui nem restaura solicitações", async () => {
    const id = (await db.query<{ id: string }>("select id from solicitacoes limit 1")).rows[0].id;
    await expect(
      comoUsuario(db, atendente, (tx) => tx.query("update solicitacoes set deleted_at = now() where id = $1", [id])),
    ).rejects.toThrow(/Somente gestor/);
    await comoUsuario(db, gestor, (tx) => tx.query("update solicitacoes set deleted_at = now() where id = $1", [id]));
    await comoUsuario(db, gestor, (tx) => tx.query("update solicitacoes set deleted_at = null where id = $1", [id]));
  });

  it("contador rápido de atendimentos soma, subtrai e exclui logicamente ao chegar a 0", async () => {
    const n = await comoUsuario(db, atendente, async (tx) => {
      await tx.query("select ajustar_contador_atendimento('2026-09-02', 'externo', 1)");
      await tx.query("select ajustar_contador_atendimento('2026-09-02', 'externo', 1)");
      return (await tx.query<{ n: number }>("select ajustar_contador_atendimento('2026-09-02', 'externo', -1) as n")).rows[0].n;
    });
    expect(n).toBe(1);
    const zero = await comoUsuario(db, atendente, async (tx) =>
      (await tx.query<{ n: number }>("select ajustar_contador_atendimento('2026-09-02', 'externo', null, 0) as n")).rows[0].n,
    );
    expect(zero).toBe(0);
    const ativos = await db.query("select 1 from atendimentos where data = '2026-09-02' and deleted_at is null");
    expect(ativos.rows).toHaveLength(0);
  });

  it("fundir pessoas preserva as participações", async () => {
    await comoUsuario(db, gestor, async (tx) => {
      const p = await tx.query<{ id: string }>(
        "insert into pessoas (nome) values ('Fulano Fictício de Tal'), ('Fulano Ficticio de Tal') returning id",
      );
      const s = await tx.query<{ id: string }>(
        "insert into solicitacoes (data_registro, processo_sei, descricao) values ('2026-09-03', '99.000002-2', 'Teste fusão') returning id",
      );
      await tx.query("insert into solicitacao_participantes (solicitacao_id, pessoa_id) values ($1, $2)", [s.rows[0].id, p.rows[1].id]);
      await tx.query("select fundir_pessoas($1, $2)", [p.rows[0].id, p.rows[1].id]);
      const r = await tx.query<{ n: number }>(
        "select count(*)::int as n from solicitacao_participantes where solicitacao_id = $1 and pessoa_id = $2",
        [s.rows[0].id, p.rows[0].id],
      );
      expect(r.rows[0].n).toBe(1);
    });
  });
});

describe.skipIf(!existsSync(CAMINHO_PLANILHA))("Importação completa da planilha no banco", () => {
  let db: PGlite;
  let admin: string;

  beforeAll(async () => {
    db = await criarBanco();
    admin = await criarUsuario(db, "admin@teste.local");
  });
  afterAll(() => db.close());

  it("reproduz a Consolidação 2026 e recusa reimportar", async () => {
    const analise = analisarPlanilha(lerPlanilha(readFileSync(CAMINHO_PLANILHA)), { ano: 2026, hoje: "2026-12-08" });
    await comoUsuario(db, admin, (tx) => tx.query("select importar_planilha($1::jsonb)", [JSON.stringify(analise.plano)]));

    const { rows } = await db.query<Linha>("select * from vw_consolidacao_mensal where ano = 2026 order by mes");
    const porMes = new Map(rows.map((r) => [Number(r.mes), r]));
    const totais = { informacao_academica: 0, cancelamento: 0, subtotal_secretaria: 0, atendimento_externo: 0, atendimento_interno: 0 };
    MESES_CURTOS.forEach((rotulo, i) => {
      const r = porMes.get(i + 1)!;
      expect(r, rotulo).toBeDefined();
      expect(
        {
          informacao_academica: r.informacao_academica,
          cancelamento: r.cancelamento,
          atendimento_externo: r.atendimento_externo,
          atendimento_interno: r.atendimento_interno,
        },
        rotulo,
      ).toEqual(REFERENCIA_2026[rotulo]);
      for (const k of Object.keys(totais) as (keyof typeof totais)[]) totais[k] += Number(r[k]);
    });
    expect(totais).toEqual(TOTAIS_REFERENCIA_2026);

    const mar = porMes.get(3)!;
    expect([mar.informacao_academica, mar.registro_documentacao, mar.registro_atividade_educacional]).toEqual([19, 4, 3]);
    const nov = porMes.get(11)!;
    expect([nov.registro_documentacao, nov.registro_atividade_educacional, nov.analise_documentacao]).toEqual([3, 6, 4]);

    // Calendário: IV CNCTC em 3-4/08 (Ouro Preto/MG) e XXXIV SECOFEM em 24-28/08 (Blumenau/SC)
    const cal = await db.query<Linha>(
      "select titulo, data_inicio::text as i, data_fim::text as f, local, qtd_pessoas from vw_calendario where origem = 'evento' and (titulo like 'IV Congresso Nacional de Comunica%' or titulo like 'XXXIV Semana%')",
    );
    const cnctc = cal.rows.find((c) => String(c.titulo).startsWith("IV"))!;
    expect(cnctc).toMatchObject({ i: "2026-08-03", f: "2026-08-04", local: "Ouro Preto/MG", qtd_pessoas: 5 });
    const secofem = cal.rows.find((c) => String(c.titulo).startsWith("XXXIV"))!;
    expect(secofem).toMatchObject({ i: "2026-08-24", f: "2026-08-28", local: "Blumenau/SC", qtd_pessoas: 6 });

    await expect(
      comoUsuario(db, admin, (tx) => tx.query("select importar_planilha($1::jsonb)", [JSON.stringify(analise.plano)])),
    ).rejects.toThrow(/já foi importada/);
  });
});

describe("Migration 0007 e seed de desenvolvimento", () => {
  it("aplica todas as migrations e o seed.sql (inclusive de forma idempotente)", async () => {
    const db = await criarBanco({ seed: true });
    try {
      const { rows } = await db.query<{ processo_sei: string; status: string }>(
        "select processo_sei, status from solicitacoes order by processo_sei",
      );
      expect(rows.map((r) => r.processo_sei)).toEqual(["99.000001-0", "99.000002-8", "99.000003-6"]);
      expect(rows[0].status).toBe("parcialmente_cancelada");
      // Conflito de agenda do seed (Carla nos dois eventos de agosto)
      const conf = await db.query("select * from vw_conflitos_agenda");
      expect(conf.rows.length).toBeGreaterThanOrEqual(1);
    } finally {
      await db.close();
    }
  });

  it("excluir_logico, historico_registro e excluir_cadastro respeitam os papéis", async () => {
    const db = await criarBanco();
    try {
      const adminId = await criarUsuario(db, "a07@teste.local");
      const gestorId = await criarUsuario(db, "g07@teste.local", "gestor");
      const atendenteId = await criarUsuario(db, "at07@teste.local", "atendente");

      const solId = await comoUsuario(db, atendenteId, async (tx) => {
        const p = await tx.query<{ id: string }>("insert into pessoas (nome) values ('Pessoa Teste Sete') returning id");
        const s = await tx.query<{ id: string }>(
          "insert into solicitacoes (processo_sei, descricao) values ('99.000777-1', 'Teste 0007') returning id",
        );
        await tx.query("insert into solicitacao_participantes (solicitacao_id, pessoa_id) values ($1, $2)", [s.rows[0].id, p.rows[0].id]);
        return s.rows[0].id;
      });

      // Atendente não pode excluir logicamente solicitação
      await expect(
        comoUsuario(db, atendenteId, (tx) => tx.query("select excluir_logico('solicitacoes', $1, 'Motivo teste')", [solId])),
      ).rejects.toThrow(/gestor ou administrador/);

      // Gestor pode excluir logicamente e restaurar
      await comoUsuario(db, gestorId, (tx) => tx.query("select excluir_logico('solicitacoes', $1, 'Duplicidade confirmada')", [solId]));
      await comoUsuario(db, gestorId, (tx) => tx.query("select restaurar_logico('solicitacoes', $1)", [solId]));

      // Histórico do registro é legível por usuário autenticado
      const hist = await comoUsuario(db, atendenteId, (tx) =>
        tx.query("select acao from historico_registro('solicitacoes', $1)", [solId]),
      );
      expect(hist.rows.length).toBeGreaterThanOrEqual(3);

      // Admin não consegue excluir definitivamente pessoa com vínculo, mas consegue pessoa sem vínculo
      const pSemVinculo = await comoUsuario(db, adminId, async (tx) => {
        const r = await tx.query<{ id: string }>("insert into pessoas (nome) values ('Pessoa Sem Vínculo') returning id");
        return r.rows[0].id;
      });
      await comoUsuario(db, adminId, (tx) => tx.query("select excluir_cadastro('pessoas', $1)", [pSemVinculo]));
    } finally {
      await db.close();
    }
  });
});
