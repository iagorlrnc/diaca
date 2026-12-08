"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import type { Anexo } from "@/lib/supabase/database.types";

const LIMITE_BYTES = 10 * 1024 * 1024; // 10 MB
const MIMES_PERMITIDOS = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const entidadeSchema = z.enum(["solicitacao", "cancelamento", "evento", "pessoa"]);

function sanitizarNomeArquivo(nome: string): string {
  const limpo = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (limpo || "arquivo").slice(0, 120);
}

export async function enviarAnexo(form: FormData) {
  return executar<Anexo>("escrever", "enviarAnexo", async ({ supabase, sessao }) => {
    const entidade = validar(entidadeSchema, form.get("entidade"));
    const entidadeId = validar(z.string().uuid("Registro inválido."), form.get("entidade_id"));
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File) || arquivo.size === 0) {
      throw new ErroValidacao("Selecione um arquivo para enviar.");
    }
    if (arquivo.size > LIMITE_BYTES) {
      throw new ErroValidacao("O arquivo excede o limite de 10 MB.");
    }
    if (!MIMES_PERMITIDOS.has(arquivo.type)) {
      throw new ErroValidacao("Tipo de arquivo não permitido. Envie PDF, imagem (PNG, JPG, WebP, GIF), DOCX ou XLSX.");
    }

    const nomeSeguro = sanitizarNomeArquivo(arquivo.name);
    const caminho = `${entidade}/${entidadeId}/${randomUUID()}-${nomeSeguro}`;
    const bytes = new Uint8Array(await arquivo.arrayBuffer());

    const { error: upErr } = await supabase.storage.from("anexos").upload(caminho, bytes, {
      contentType: arquivo.type,
      upsert: false,
    });
    if (upErr) throw upErr;

    const { data, error } = await supabase
      .from("anexos")
      .insert({
        entidade,
        entidade_id: entidadeId,
        storage_path: caminho,
        nome_arquivo: arquivo.name,
        mime: arquivo.type,
        tamanho_bytes: arquivo.size,
        enviado_por: sessao.id,
      })
      .select("*")
      .single();

    if (error) {
      await supabase.storage.from("anexos").remove([caminho]);
      throw error;
    }
    return data;
  });
}

export async function obterUrlAnexo(anexoId: string) {
  return executar<{ url: string; nome: string }>("exportar", "obterUrlAnexo", async ({ supabase }) => {
    const id = validar(z.string().uuid("Anexo inválido."), anexoId);
    const anexo = ok(await supabase.from("anexos").select("storage_path, nome_arquivo").eq("id", id).single());
    const { data, error } = await supabase.storage.from("anexos").createSignedUrl(anexo.storage_path, 120, {
      download: anexo.nome_arquivo,
    });
    if (error || !data?.signedUrl) throw error ?? new Error("Falha ao gerar link.");
    return { url: data.signedUrl, nome: anexo.nome_arquivo };
  });
}

export async function excluirAnexo(anexoId: string) {
  return executar<null>("exclusao_definitiva", "excluirAnexo", async ({ supabase }) => {
    const id = validar(z.string().uuid("Anexo inválido."), anexoId);
    const anexo = ok(await supabase.from("anexos").select("storage_path").eq("id", id).single());
    ok(await supabase.from("anexos").delete().eq("id", id));
    await supabase.storage.from("anexos").remove([anexo.storage_path]);
    return null;
  });
}
