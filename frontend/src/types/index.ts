export type StatusObrigacao =
  | 'PENDENTE'
  | 'EM_ANDAMENTO'
  | 'EM_REVISAO'
  | 'ENTREGA_PARCIAL'
  | 'ENTREGUE'
  | 'ATRASADO'

export interface Empresa {
  id: string
  cnpj: string
  razao_social: string
  bu: string
  ativa: boolean
  nome_fantasia?: string | null
  porte?: PorteEmpresa | null
  logo_url?: string | null
  logo_url_escuro?: string | null
  cartao_cnpj_atualizado_em?: string | null
}

export type PorteEmpresa = 'Pequeno' | 'Médio' | 'Grande'
export type AreaContato = 'contabil' | 'contas_pagar'

export interface EmpresaContato {
  id: string
  empresa_id: string
  area: AreaContato
  nome: string | null
  email: string | null
  ordem: number
}

export interface EmpresaUnidade {
  id: string
  cnpj: string
  razao_social: string
  nome_fantasia: string | null
  bu: string
  porte: string | null
  ativa: boolean
  matriz: boolean
  contatos: EmpresaContato[]
  contatos_diferentes: boolean
  cartao_cnpj_atualizado_em: string | null
  certificado: CertificadoDigital | null
}

export interface CertificadoDigital {
  empresa_id: string
  titular: string | null
  cnpj: string | null
  emissor: string | null
  numero_serie: string | null
  valido_de: string | null
  valido_ate: string | null
  atualizado_em: string
}

export type SituacaoCertidao = 'negativa' | 'positiva_efeitos_negativa' | 'positiva'

export interface Certidao {
  empresa_id: string
  esfera: 'federal' | 'estadual' | 'municipal'
  situacao: SituacaoCertidao | null
  emitida_em: string | null
  valida_ate: string | null
  codigo_controle: string | null
  atualizado_em: string
}

export interface EmpresaGrupo {
  raiz: string
  nome: string
  porte: PorteEmpresa | null
  logo_url: string | null
  logo_url_escuro: string | null
  bus: string[]
  matriz: EmpresaUnidade
  filiais: EmpresaUnidade[]
  contatos: Record<AreaContato, EmpresaContato[]>
  certidoes: Certidao[]
  responsaveis_fiscais: { id: string; nome: string; total: number }[]
  obrigacoes_total: number
  obrigacoes_entregues: number
  obrigacoes_atrasadas: number
}

export interface Atividade {
  id: string
  nome: string
  requer_apuracao: boolean
  dia_prazo_legal: number | null
  dia_prazo_fiscal: number | null
  recorrencia: string
  ativa: boolean
}

export interface Responsavel {
  id: string
  nome: string
  email: string | null
  ativo: boolean
  auth_user_id?: string | null
  capacidade_max?: number | null
  /** URL da foto de perfil (opcional — pronta para upload futuro). */
  foto_url?: string | null
}

export type UsuarioRole = 'admin' | 'diretor' | 'user'

export interface Usuario {
  id: string
  email: string
  role: UsuarioRole
  created_at: string
  ativo: boolean
}

export interface UsuarioCreate {
  email: string
  password: string
  nome?: string
  role?: UsuarioRole
  responsavel_id?: string | null
}

export type TarefaCategoria = 'fechamento' | 'outras'

export const TAREFA_CATEGORIA_OPTIONS: {
  value: TarefaCategoria
  label: string
}[] = [
  { value: 'fechamento', label: 'Fechamento' },
  { value: 'outras', label: 'Outras' },
]

export function tarefaCategoriaLabel(categoria: TarefaCategoria | string): string {
  return (
    TAREFA_CATEGORIA_OPTIONS.find((o) => o.value === categoria)?.label ??
    categoria
  )
}

export interface Obrigacao {
  id: string
  empresa_id: string
  atividade_id: string
  responsavel_id: string | null
  competencia: string
  prazo_legal: string | null
  prazo_fiscal: string | null
  data_entrega: string | null
  status: StatusObrigacao
  recibo_path: string | null
  recibo_numero: string | null
  observacao: string | null
  motivo_atraso?: string | null
  categoria?: TarefaCategoria
  empresa: Empresa | null
  atividade: Atividade | null
  responsavel: Responsavel | null
  /** Principal primeiro, depois os co-responsáveis. */
  responsaveis?: Responsavel[]
  urgencia: string | null
  /** Data da entrega guardada ao reabrir; preenchida = reaberta. */
  entrega_original?: string | null
  /** Passou por Entrega parcial: nunca conta como entregue fora do prazo. */
  via_entrega_parcial?: boolean
  aprovado_por?: string | null
  aprovado_em?: string | null
  reprovado_motivo?: string | null
}

export interface Tarefa {
  id: string
  titulo: string
  descricao: string | null
  categoria: TarefaCategoria
  status: StatusObrigacao
  competencia: string | null
  prazo: string | null
  hora_inicio: string | null
  hora_fim: string | null
  empresa_id: string | null
  atividade_id?: string | null
  obrigacao_id: string | null
  responsavel_id: string
  solicitante_nome: string
  motivo_atraso: string | null
  entregue_em: string | null
  entrega_original?: string | null
  /** Passou por Entrega parcial: nunca conta como entregue fora do prazo. */
  via_entrega_parcial?: boolean
  created_by: string | null
  created_at?: string | null
  updated_at?: string | null
  empresa: Empresa | null
  atividade?: Atividade | null
  responsavel: Responsavel | null
  urgencia: string | null
}

export interface TarefaCreate {
  titulo: string
  solicitante_nome: string
  descricao?: string | null
  categoria?: TarefaCategoria
  status?: StatusObrigacao
  competencia?: string | null
  prazo: string
  hora_inicio: string
  hora_fim: string
  empresa_id?: string | null
  atividade_id?: string | null
  obrigacao_id?: string | null
  responsavel_id?: string | null
}

export interface TarefaUpdate {
  titulo?: string
  descricao?: string | null
  status?: StatusObrigacao
  competencia?: string | null
  prazo?: string | null
  hora_inicio?: string | null
  hora_fim?: string | null
  empresa_id?: string | null
  atividade_id?: string | null
  obrigacao_id?: string | null
  responsavel_id?: string | null
  solicitante_nome?: string
  motivo_atraso?: string | null
}

export type WorkOrigem = 'obrigacao' | 'tarefa'

export interface WorkItem {
  key: string
  origem: WorkOrigem
  id: string
  title: string
  subtitle: string
  responsavelNome: string | null
  solicitanteNome?: string | null
  prazo: string | null
  horaInicio?: string | null
  horaFim?: string | null
  status: StatusObrigacao
  urgencia: string | null
  /** Data da entrega anterior quando o item foi reaberto. */
  entregaOriginal?: string | null
  categoria: TarefaCategoria
  obrigacao?: Obrigacao
  tarefa?: Tarefa
}


export interface ObrigacaoUpdate {
  status?: StatusObrigacao
  prazo_legal?: string | null
  prazo_fiscal?: string | null
  data_entrega?: string | null
  recibo_numero?: string | null
  observacao?: string | null
  motivo_atraso?: string | null
}

export interface Comentario {
  id: string
  obrigacao_id: string
  user_id: string
  autor_email: string | null
  texto: string
  created_at: string
}

export interface TarefaAudit {
  id: string
  tarefa_id: string
  user_id: string | null
  acao: string
  created_at: string
}

export interface AuditLog {
  id: string
  obrigacao_id: string
  user_id: string | null
  acao: string
  campo: string | null
  valor_anterior: string | null
  valor_novo: string | null
  created_at: string
}

export interface Notificacao {
  id: string
  user_id: string
  obrigacao_id: string | null
  tipo: string
  titulo: string
  corpo: string
  lida: boolean
  created_at: string
}

export interface CalendarioEmpresa {
  id: string
  nome: string
  logo_url?: string | null
  logo_url_escuro?: string | null
  bu?: string | null
}

export interface CalendarioDia {
  data: string
  total: number
  atrasadas: number
  por_status: Record<string, number>
  reabertas: number
  tarefas: number
  empresas: CalendarioEmpresa[]
  mais_empresas: number
}

export interface CalendarioResponse {
  dias: CalendarioDia[]
  detalhe: Obrigacao[]
  tarefas?: Tarefa[]
}

export interface DashboardSummary {
  total: number
  pendente: number
  em_andamento: number
  em_revisao: number
  entregue: number
  atrasado: number
  vence_em_7_dias: number
  percentual_entregue: number
  por_bu: Record<string, number>
  por_responsavel: Record<string, number>
  capacidade_por_responsavel?: Record<string, number | null>
}

export interface GerarCompetenciaResponse {
  criadas: number
  ignoradas: number
  competencia_destino: string
  competencia_origem: string | null
}

export interface ImportResult {
  empresas: number
  atividades: number
  responsaveis: number
  obrigacoes: number
  tarefas?: number
  competencia: string
}

export interface FilterValues {
  competencia: string
  /** Multi-mês (perfil Matheus): meses "YYYY-MM" selecionados. */
  competencias?: string[]
  bu: string
  status: string
  search: string
  responsavel_id?: string
  responsavel_ids?: string[]
  atividade_id?: string
}

export const KANBAN_COLUMNS: { id: StatusObrigacao; label: string }[] = [
  { id: 'PENDENTE', label: 'Pendente' },
  { id: 'EM_ANDAMENTO', label: 'Em andamento' },
  { id: 'EM_REVISAO', label: 'Em revisão' },
  { id: 'ENTREGA_PARCIAL', label: 'Entrega parcial' },
  { id: 'ENTREGUE', label: 'Entregue' },
]

export interface PainelFiscalPendencia {
  id: string
  empresa: string
  razao_social: string
  situacao_cnpj: string
  cnpj: string
  cidade_iss: string
  uf: string
  orgao: string
  sucedida: string
  data_inscricao: string | null
  cnpj_sucedida: string
  empresa_sucedida: string
  natureza: string
  fase: string
  tipo: string
  situacao: string
  codigo: string
  mes: number | null
  ano: number | null
  periodo_apuracao: string
  vencimento: string | null
  principal: number | null
  multa: number | null
  juros: number | null
  total: number | null
  motivo: string
  numero_processo: string
  cnd: string
  validade_cnd: string | null
  status_cnd: string
  nota_01: string
  nota_02: string
  /** Preenchida = débito regularizado (sai do valor em aberto). */
  entregue_em: string | null
  entrega_obs: string
}

/** Linha do histórico de pendências e PER/DCOMP. */
export interface FiscalAudit {
  id: string
  acao: string
  user_email: string
  created_at: string
}

export type PerdcompPrazoSituacao =
  | 'vencido'
  | 'vence_7d'
  | 'no_prazo'
  | 'sem_prazo'
  | 'entregue'

export interface PerdcompFields {
  perdcomp: string
  processo: string
  empresa: string
  tributo_credito: string
  periodo: string
  valor_pedido: number | null
  status: string
  observacoes: string
  prazo_cumprimento: string
  data_base_ciencia: string
  data_limite: string | null
  providencia: string
}

export interface PerdcompProcesso extends PerdcompFields {
  id: string
  prazo_situacao: PerdcompPrazoSituacao
  dias_para_prazo: number | null
  /** Preenchida = providência cumprida (sai do valor em aberto). */
  entregue_em: string | null
  entrega_obs: string
  updated_at: string | null
}

export interface PerdcompSummary {
  total_processos: number
  processos_abertos: number
  processos_entregues: number
  valor_total: number
  valor_aberto: number
  valor_entregue: number
  valor_indeferido: number
  por_status: { status: string; quantidade: number; valor: number }[]
  por_empresa: { empresa: string; quantidade: number; valor: number }[]
  prazos: {
    vencidos: number
    vence_7d: number
    vence_30d: number
    sem_prazo: number
  }
}

export interface PainelFiscalSummary {
  total_empresas: number
  ativas: number
  baixadas: number
  cnd_valida: number
  cnd_pendente: number
  com_observacao: number
  por_orgao_count: Record<string, number>
  por_orgao_valor: Record<string, number>
  /** Em aberto; débitos entregues ficam em total_entregue. */
  total_valor: number
  total_entregue: number
  pendencias_abertas: number
  pendencias_entregues: number
  anos: number[]
  meses: number[]
}

export type CreditoStatus =
  | 'em_uso'
  | 'disponivel'
  | 'esgotado'
  | 'fora_consolidada'

export interface CreditoMovimento {
  competencia: string
  selic_mensal: number
  selic_acumulada: number
  credito_original: number
  saldo_atualizado: number
  principal: number
  juros: number
  total_compensado: number
  credito_remanescente: number
  credito_original_utilizado: number
  credito_original_remanescente: number
  atualiz_mes: number
}

export interface CreditoCompensacao {
  id: string
  credito_id: string
  competencia: string
  valor: number
  multa: number
  juros_evento: number
  data_compensacao: string | null
  numero_dcomp: string
  cod_receita: string
  debito_compensado: string
}

export interface CreditoCadastro {
  id: string
  controle_id: string
  codigo_interno: number
  tipo_credito: string
  tributo: string
  ano_calendario: number | null
  credito_original_inicial: number
  data_inicio_atualizacao: string | null
  na_consolidada: boolean
  ativo: boolean
  observacao: string
  status: CreditoStatus
  movimento_ref: CreditoMovimento | null
  movimentos: CreditoMovimento[]
  compensacoes: CreditoCompensacao[]
}

export interface CreditoControle {
  id: string
  empresa_id: string
  conta_contabil: string
  descricao_conta: string
  competencia_atual: string | null
  updated_at: string | null
}

export interface CreditoConsolidada {
  competencia: string
  total_compensado: number
  credito_remanescente: number
  selic_mes: number
  credito_original: number
  saldo_atualizado: number
  percentual_utilizado: number | null
  pct_hint?: string
  por_tributo: Record<
    string,
    { original: number; compensado: number; remanescente: number; saldo: number }
  >
  linhas: {
    codigo_interno: number
    tipo_credito: string
    tributo: string
    ano_calendario: number | null
    movimento: CreditoMovimento | null
  }[]
}

export interface CreditosDashboard {
  empresa: {
    id: string
    razao_social: string
    cnpj: string
    logo_url?: string | null
    logo_url_escuro?: string | null
  }
  controle: CreditoControle | null
  competencia: string
  consolidada: CreditoConsolidada | null
  creditos: CreditoCadastro[]
  selic: {
    competencia: string
    taxa_mensal: number
    taxa_percentual: number
  }[]
}

export interface CreditosImportResult {
  ok: boolean
  imported: number
  selic: number
  na_consolidada: number[]
  conta_contabil: string
  warnings: string[]
  diffs: {
    codigo: number
    campo: string
    engine: number
    excel: number
    delta: number
  }[]
  cnpj_arquivo: string
}

export type EtapaFechamento =
  | 'faturamento'
  | 'apuracao'
  | 'provisao'
  | 'piscofins'
  | 'cprb'
  | 'rec_fin_piscofins'
  | 'irpj_csll'
  | 'apuracao_importacao'

export interface ControleFechamentoItem {
  id?: string | null
  competencia: string
  etapa: EtapaFechamento
  empresa_slug: string
  empresa: string
  liberado: boolean
  obs: string
  updated_by?: string | null
  updated_by_nome?: string | null
  updated_at?: string | null
}

export interface ControleFechamentoUpsert {
  competencia: string
  etapa: EtapaFechamento
  empresa_slug: string
  empresa: string
  liberado: boolean
  obs: string
}
