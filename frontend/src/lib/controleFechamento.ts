/** Constantes e helpers do controle de fechamento (lista fixa do MD). */

export const EMPRESAS_FECHAMENTO = [
  'ATS',
  'BGM',
  'BPS',
  'BRK',
  'BSOFT',
  'BUONNY',
  'BUONNY Filial',
  'COMPROVEI',
  'DATAMEX',
  'FUSION',
  'GBM Consultoria',
  'GBM Logística',
  'GRIDNET',
  'HIVELOG',
  'IAMTECH',
  'KMM',
  'KMM - ATUA',
  'KMM -SIGNA',
  'LogOne(KMM)',
  'MAG',
  'MULTISOFTWARE',
  'nstech S.A',
  'NSKOTE',
  'NSPedágio',
  'nstech FS',
  'NSTECH GR',
  'nstech MK',
  'ONISYS',
  'OPEN',
  'OTIMIZY',
  'QUALP',
  'ROUTEASY',
  'RUNTEC',
  'TRÁFEGUS',
  'TRIZY',
] as const

/** CPRB só se aplica a este subconjunto. */
export const EMPRESAS_CPRB = [
  'ATS',
  'BGM',
  'BSOFT',
  'DATAMEX',
  'FUSION',
  'HIVELOG',
  'KMM',
  'NSTECH GR',
  'TRIZY',
] as const

const EMPRESAS_CPRB_SET = new Set<string>(EMPRESAS_CPRB)

export type EtapaFechamentoId =
  | 'faturamento'
  | 'apuracao'
  | 'provisao'
  | 'piscofins'
  | 'cprb'
  | 'rec_fin_piscofins'
  | 'irpj_csll'
  | 'apuracao_importacao'

export const ETAPAS_FECHAMENTO: {
  id: EtapaFechamentoId
  nome: string
  ab: string
}[] = [
  { id: 'faturamento', nome: 'Faturamento', ab: 'Fat.' },
  { id: 'apuracao', nome: 'Apuração', ab: 'Apur.' },
  { id: 'provisao', nome: 'Provisão Cutoff', ab: 'Prov.' },
  { id: 'piscofins', nome: 'Apuração PIS/COFINS', ab: 'PIS/COF' },
  { id: 'cprb', nome: 'CPRB', ab: 'CPRB' },
  {
    id: 'rec_fin_piscofins',
    nome: 'Receitas Financeiras (PIS/COFINS)',
    ab: 'Rec.Fin.',
  },
  { id: 'irpj_csll', nome: 'IRPJ/CSLL', ab: 'IRPJ/CSLL' },
  { id: 'apuracao_importacao', nome: 'Apuração Importação', ab: 'Imp.' },
]

export type TabFechamento = 'dashboard' | EtapaFechamentoId

export function slugEmpresa(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function chaveStatus(etapa: EtapaFechamentoId, empresaSlug: string): string {
  return `${etapa}__${empresaSlug}`
}

/** CPRB só para a lista restrita; demais etapas para todas. */
export function etapaAplica(etapa: EtapaFechamentoId, empresa: string): boolean {
  if (etapa !== 'cprb') return true
  return EMPRESAS_CPRB_SET.has(empresa)
}

export function etapasDaEmpresa(empresa: string) {
  return ETAPAS_FECHAMENTO.filter((et) => etapaAplica(et.id, empresa))
}

export function empresasDaEtapa(etapa: EtapaFechamentoId): readonly string[] {
  if (etapa === 'cprb') return EMPRESAS_CPRB
  return EMPRESAS_FECHAMENTO
}

export function totalEtapasPorEmpresa(empresa: string): number {
  return etapasDaEmpresa(empresa).length
}

export function totalItensControle(): number {
  let n = 0
  for (const emp of EMPRESAS_FECHAMENTO) {
    n += totalEtapasPorEmpresa(emp)
  }
  return n
}

export const TOTAL_ETAPAS = totalItensControle()

export interface StatusMapItem {
  liberado: boolean
  obs: string
  updated_by?: string | null
  updated_by_nome?: string | null
  updated_at?: string | null
  id?: string | null
}

export function emptyStatus(): StatusMapItem {
  return { liberado: false, obs: '' }
}

export function buildStatusMap(
  rows: {
    etapa: EtapaFechamentoId
    empresa_slug: string
    liberado: boolean
    obs: string
    updated_by?: string | null
    updated_by_nome?: string | null
    updated_at?: string | null
    id?: string | null
  }[],
): Map<string, StatusMapItem> {
  const map = new Map<string, StatusMapItem>()
  for (const row of rows) {
    map.set(chaveStatus(row.etapa, row.empresa_slug), {
      liberado: row.liberado,
      obs: row.obs || '',
      updated_by: row.updated_by,
      updated_by_nome: row.updated_by_nome,
      updated_at: row.updated_at,
      id: row.id,
    })
  }
  return map
}

export function getStatus(
  map: Map<string, StatusMapItem>,
  etapa: EtapaFechamentoId,
  empresaSlug: string,
): StatusMapItem {
  return map.get(chaveStatus(etapa, empresaSlug)) ?? emptyStatus()
}

export function countLiberados(map: Map<string, StatusMapItem>): number {
  let n = 0
  for (const emp of EMPRESAS_FECHAMENTO) {
    const slug = slugEmpresa(emp)
    for (const et of etapasDaEmpresa(emp)) {
      if (getStatus(map, et.id, slug).liberado) n += 1
    }
  }
  return n
}

export function countLiberadosEtapa(
  map: Map<string, StatusMapItem>,
  etapa: EtapaFechamentoId,
): number {
  let n = 0
  for (const emp of empresasDaEtapa(etapa)) {
    if (getStatus(map, etapa, slugEmpresa(emp)).liberado) n += 1
  }
  return n
}

/** Empresas com todas as etapas aplicáveis liberadas. */
export function countEmpresasCompletas(map: Map<string, StatusMapItem>): number {
  let n = 0
  for (const emp of EMPRESAS_FECHAMENTO) {
    const slug = slugEmpresa(emp)
    if (etapasDaEmpresa(emp).every((et) => getStatus(map, et.id, slug).liberado)) {
      n += 1
    }
  }
  return n
}

export function empresaTemPendencia(
  map: Map<string, StatusMapItem>,
  empresa: string,
): boolean {
  const slug = slugEmpresa(empresa)
  return etapasDaEmpresa(empresa).some((et) => !getStatus(map, et.id, slug).liberado)
}

export function empresa100(
  map: Map<string, StatusMapItem>,
  empresa: string,
): boolean {
  const slug = slugEmpresa(empresa)
  return etapasDaEmpresa(empresa).every((et) => getStatus(map, et.id, slug).liberado)
}

export function matrizTsv(map: Map<string, StatusMapItem>): string {
  const header = ['Empresa', ...ETAPAS_FECHAMENTO.map((e) => e.nome), 'Total'].join(
    '\t',
  )
  const lines = EMPRESAS_FECHAMENTO.map((emp) => {
    const slug = slugEmpresa(emp)
    const cells = ETAPAS_FECHAMENTO.map((et) => {
      if (!etapaAplica(et.id, emp)) return 'N/A'
      return getStatus(map, et.id, slug).liberado ? 'Liberado' : 'Não liberado'
    })
    const aplicaveis = etapasDaEmpresa(emp)
    const total = aplicaveis.filter((et) =>
      getStatus(map, et.id, slug).liberado,
    ).length
    return [emp, ...cells, `${total}/${aplicaveis.length}`].join('\t')
  })
  return [header, ...lines].join('\n')
}
