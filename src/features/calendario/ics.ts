// Geração de arquivo iCalendar (.ics) RFC 5545 para eventos e itens do calendário.
import { addDays } from "date-fns";
import { dataLocal, paraISO } from "@/lib/datas";
import type { ItemCalendario } from "@/lib/supabase/database.types";

function escaparIcs(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function dataIcs(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, "");
}

function horaIcs(hora: string): string {
  return hora.replace(/:/g, "").slice(0, 6).padEnd(6, "0");
}

export function gerarIcs(itens: ItemCalendario[], nomeCalendario = "DIACA — Secretaria Acadêmica"): string {
  const agora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const linhas: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DIACA//Secretaria Academica//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escaparIcs(nomeCalendario)}`,
    "X-WR-TIMEZONE:America/Sao_Paulo",
  ];

  for (const item of itens) {
    linhas.push("BEGIN:VEVENT");
    linhas.push(`UID:${item.origem}-${item.origem_id}@diaca.local`);
    linhas.push(`DTSTAMP:${agora}`);

    if (item.dia_inteiro || !item.hora_inicio) {
      // Em iCalendar, DTEND de eventos de dia inteiro é exclusivo (+1 dia)
      const fimExclusivo = paraISO(addDays(dataLocal(item.data_fim || item.data_inicio), 1));
      linhas.push(`DTSTART;VALUE=DATE:${dataIcs(item.data_inicio)}`);
      linhas.push(`DTEND;VALUE=DATE:${dataIcs(fimExclusivo)}`);
    } else {
      linhas.push(`DTSTART;TZID=America/Sao_Paulo:${dataIcs(item.data_inicio)}T${horaIcs(item.hora_inicio)}`);
      const fimHora = item.hora_fim ? horaIcs(item.hora_fim) : horaIcs(item.hora_inicio);
      linhas.push(`DTEND;TZID=America/Sao_Paulo:${dataIcs(item.data_fim || item.data_inicio)}T${fimHora}`);
    }

    const titulo =
      item.qtd_pessoas && item.origem === "evento"
        ? `${item.titulo} (${item.qtd_pessoas} pessoa${item.qtd_pessoas > 1 ? "s" : ""})`
        : item.titulo;
    linhas.push(`SUMMARY:${escaparIcs(titulo)}`);
    if (item.local) linhas.push(`LOCATION:${escaparIcs(item.local)}`);
    if (item.situacao === "cancelado") linhas.push("STATUS:CANCELLED");
    linhas.push(`CATEGORIES:${escaparIcs(item.categoria.toUpperCase())}`);
    linhas.push("END:VEVENT");
  }

  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n") + "\r\n";
}
