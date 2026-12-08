import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Gauge,
  HandHelping,
  History,
  LayoutGrid,
  type LucideIcon,
  Settings,
  Sheet,
  Upload,
  Users,
  UserCog,
  XCircle,
  Ticket,
} from "lucide-react";
import type { Acao } from "@/lib/permissoes";

export type ItemNav = {
  titulo: string;
  href: string;
  icone: LucideIcon;
  selo?: "pendentes" | "cancelamentosMes" | "atendimentosHoje";
  exige?: Acao;
};
export type GrupoNav = { titulo: string; itens: ItemNav[] };

export const NAVEGACAO: GrupoNav[] = [
  {
    titulo: "Visão geral",
    itens: [
      { titulo: "Painel", href: "/painel", icone: Gauge },
      { titulo: "Calendário", href: "/calendario", icone: CalendarDays },
    ],
  },
  {
    titulo: "Registros",
    itens: [
      { titulo: "Solicitações", href: "/solicitacoes", icone: ClipboardList, selo: "pendentes" },
      { titulo: "Registros acadêmicos", href: "/registros", icone: FileText },
      { titulo: "Cancelamentos", href: "/cancelamentos", icone: XCircle, selo: "cancelamentosMes" },
      { titulo: "Atendimentos", href: "/atendimentos", icone: HandHelping, selo: "atendimentosHoje" },
    ],
  },
  {
    titulo: "Consultas",
    itens: [
      { titulo: "Quantitativo de pessoas", href: "/quantitativo", icone: BarChart3 },
      { titulo: "Processos SEI", href: "/processos", icone: FileSearch },
      { titulo: "Consolidação", href: "/consolidacao", icone: Sheet },
      { titulo: "Relatórios", href: "/relatorios", icone: FileSpreadsheet },
    ],
  },
  {
    titulo: "Cadastros",
    itens: [
      { titulo: "Eventos", href: "/eventos", icone: Ticket },
      { titulo: "Pessoas", href: "/pessoas", icone: Users },
    ],
  },
  {
    titulo: "Administração",
    itens: [
      { titulo: "Importar planilha", href: "/admin/importacao", icone: Upload, exige: "importacao" },
      { titulo: "Usuários e perfis", href: "/admin/usuarios", icone: UserCog, exige: "usuarios" },
      { titulo: "Auditoria", href: "/admin/auditoria", icone: History, exige: "auditoria" },
      { titulo: "Configurações", href: "/admin/configuracoes", icone: Settings, exige: "configuracoes" },
    ],
  },
];

export const TITULOS_ROTA: Record<string, string> = {
  painel: "Painel",
  calendario: "Calendário",
  solicitacoes: "Solicitações",
  registros: "Registros acadêmicos",
  cancelamentos: "Cancelamentos",
  atendimentos: "Atendimentos",
  quantitativo: "Quantitativo de pessoas",
  processos: "Processos SEI",
  consolidacao: "Consolidação",
  relatorios: "Relatórios",
  eventos: "Eventos",
  pessoas: "Pessoas",
  admin: "Administração",
  importacao: "Importar planilha",
  usuarios: "Usuários e perfis",
  auditoria: "Auditoria",
  configuracoes: "Configurações",
  ajuda: "Ajuda e atalhos",
  perfil: "Perfil",
};

export const NOVOS: { titulo: string; href: string; icone: LucideIcon }[] = [
  { titulo: "Nova solicitação", href: "/solicitacoes?novo=1", icone: ClipboardList },
  { titulo: "Novo registro acadêmico", href: "/registros?novo=1", icone: FileText },
  { titulo: "Novo cancelamento", href: "/cancelamentos?novo=1", icone: XCircle },
  { titulo: "Novo atendimento", href: "/atendimentos?novo=1", icone: HandHelping },
  { titulo: "Novo evento", href: "/eventos?novo=1", icone: Ticket },
  { titulo: "Novo item de agenda", href: "/calendario?novo=agenda", icone: LayoutGrid },
];
