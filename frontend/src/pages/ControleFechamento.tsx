import { Check, ClipboardCopy, Loader2, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import GlassMonthPicker from '../components/GlassMonthPicker'
import { useAuth } from '../context/AuthContext'
import { apiFetch, ApiError } from '../lib/api'
import {
  EMPRESAS_FECHAMENTO,
  ETAPAS_FECHAMENTO,
  TOTAL_ETAPAS,
  buildStatusMap,
  chaveStatus,
  countEmpresasCompletas,
  countLiberados,
  countLiberadosEtapa,
  empresa100,
  empresaTemPendencia,
  getStatus,
  matrizTsv,
  slugEmpresa,
  type EtapaFechamentoId,
  type StatusMapItem,
  type TabFechamento,
} from '../lib/controleFechamento'
import {
  currentCompetenciaMonth,
  formatCompetencia,
  monthToCompetencia,
} from '../lib/format'
import type { ControleFechamentoItem, ControleFechamentoUpsert } from '../types'

type DashFilter = 'todas' | 'pendencia' | 'completas'
type EtapaFilter = 'todos' | 'nao' | 'sim'

type ToastState = {
  message: string
  previous: ControleFechamentoUpsert[]
} | null

const POLL_MS = 25_000
const TOAST_MS = 6_000

function isTab(value: string | null): value is TabFechamento {
  if (!value) return false
  if (value === 'dashboard') return true
  return ETAPAS_FECHAMENTO.some((e) => e.id === value)
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function autorLabel(item: StatusMapItem): string {
  return item.updated_by_nome?.trim() || '—'
}

export default function ControleFechamento() {
  const { canWrite } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab: TabFechamento = isTab(tabParam) ? tabParam : 'dashboard'

  const [month, setMonth] = useState(currentCompetenciaMonth)
  const competencia = monthToCompetencia(month)

  const [map, setMap] = useState<Map<string, StatusMapItem>>(() => new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [readOnlyNote, setReadOnlyNote] = useState(false)

  const [dashQ, setDashQ] = useState('')
  const [dashFilter, setDashFilter] = useState<DashFilter>('todas')
  const [etapaQ, setEtapaQ] = useState('')
  const [etapaFilter, setEtapaFilter] = useState<EtapaFilter>('todos')

  const [toast, setToast] = useState<ToastState>(null)
  const toastTimer = useRef<number | null>(null)
  const [dlgOpen, setDlgOpen] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const queues = useRef(new Map<string, Promise<void>>())

  const setTab = useCallback(
    (next: TabFechamento) => {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (next === 'dashboard') p.delete('tab')
          else p.set('tab', next)
          return p
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const load = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!opts?.soft) setLoading(true)
      setError(null)
      try {
        const rows = await apiFetch<ControleFechamentoItem[]>(
          `/api/controle-fechamento?competencia=${encodeURIComponent(competencia)}`,
        )
        setMap(buildStatusMap(rows))
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar o controle de fechamento'
        setError(msg)
      } finally {
        if (!opts?.soft) setLoading(false)
      }
    },
    [competencia],
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const id = window.setInterval(() => {
      void load({ soft: true })
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [load])

  const showToast = useCallback((message: string, previous: ControleFechamentoUpsert[]) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast({ message, previous })
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS)
  }, [])

  const enqueue = useCallback((key: string, job: () => Promise<void>) => {
    const prev = queues.current.get(key) ?? Promise.resolve()
    const next = prev
      .catch(() => undefined)
      .then(job)
      .finally(() => {
        if (queues.current.get(key) === next) queues.current.delete(key)
      })
    queues.current.set(key, next)
    return next
  }, [])

  const applyLocal = useCallback(
    (items: ControleFechamentoUpsert[]) => {
      setMap((curr) => {
        const next = new Map(curr)
        const now = new Date().toISOString()
        for (const item of items) {
          const key = chaveStatus(item.etapa, item.empresa_slug)
          const prev = next.get(key) ?? { liberado: false, obs: '' }
          next.set(key, {
            ...prev,
            liberado: item.liberado,
            obs: item.obs,
            updated_at: now,
          })
        }
        return next
      })
    },
    [],
  )

  const mergeServer = useCallback((rows: ControleFechamentoItem[]) => {
    setMap((curr) => {
      const next = new Map(curr)
      for (const row of rows) {
        next.set(chaveStatus(row.etapa, row.empresa_slug), {
          liberado: row.liberado,
          obs: row.obs || '',
          updated_by: row.updated_by,
          updated_by_nome: row.updated_by_nome,
          updated_at: row.updated_at,
          id: row.id,
        })
      }
      return next
    })
  }, [])

  const writeItems = useCallback(
    async (
      items: ControleFechamentoUpsert[],
      previous: ControleFechamentoUpsert[],
      toastMsg: string,
      mode: 'item' | 'lote' = 'item',
    ) => {
      if (!canWrite) {
        setReadOnlyNote(true)
        return
      }
      applyLocal(items)
      showToast(toastMsg, previous)

      const run = async () => {
        try {
          if (mode === 'lote' || items.length > 1) {
            const rows = await apiFetch<ControleFechamentoItem[]>(
              '/api/controle-fechamento/liberar-lote',
              {
                method: 'POST',
                body: JSON.stringify({ competencia, items }),
              },
            )
            mergeServer(rows)
          } else {
            const row = await apiFetch<ControleFechamentoItem>(
              '/api/controle-fechamento/item',
              {
                method: 'PUT',
                body: JSON.stringify(items[0]),
              },
            )
            mergeServer([row])
          }
        } catch (err) {
          applyLocal(previous)
          if (err instanceof ApiError && err.status === 403) {
            setReadOnlyNote(true)
          }
          setError(
            err instanceof ApiError ? err.message : 'Falha ao gravar alteração',
          )
        }
      }

      if (items.length === 1) {
        const key = chaveStatus(items[0].etapa, items[0].empresa_slug)
        setBusyKey(key)
        await enqueue(key, run)
        setBusyKey(null)
      } else {
        await run()
      }
    },
    [
      applyLocal,
      canWrite,
      competencia,
      enqueue,
      mergeServer,
      showToast,
    ],
  )

  const toggleCelula = useCallback(
    (empresa: string, etapa: EtapaFechamentoId) => {
      if (!canWrite) {
        setReadOnlyNote(true)
        return
      }
      const slug = slugEmpresa(empresa)
      const curr = getStatus(map, etapa, slug)
      const nextLiberado = !curr.liberado
      const item: ControleFechamentoUpsert = {
        competencia,
        etapa,
        empresa_slug: slug,
        empresa,
        liberado: nextLiberado,
        obs: curr.obs,
      }
      const previous: ControleFechamentoUpsert = {
        ...item,
        liberado: curr.liberado,
      }
      void writeItems(
        [item],
        [previous],
        nextLiberado ? `${empresa}: liberado` : `${empresa}: não liberado`,
      )
    },
    [canWrite, competencia, map, writeItems],
  )

  const saveObs = useCallback(
    (empresa: string, etapa: EtapaFechamentoId, obs: string) => {
      if (!canWrite) return
      const slug = slugEmpresa(empresa)
      const curr = getStatus(map, etapa, slug)
      const trimmed = obs.slice(0, 500)
      if (trimmed === (curr.obs || '')) return
      const item: ControleFechamentoUpsert = {
        competencia,
        etapa,
        empresa_slug: slug,
        empresa,
        liberado: curr.liberado,
        obs: trimmed,
      }
      const previous: ControleFechamentoUpsert = {
        ...item,
        obs: curr.obs || '',
      }
      void writeItems([item], [previous], `Obs. de ${empresa} atualizada`)
    },
    [canWrite, competencia, map, writeItems],
  )

  const liberados = countLiberados(map)
  const pct = Math.round((liberados / TOTAL_ETAPAS) * 100)
  const empresasOk = countEmpresasCompletas(map)

  const empresasDash = useMemo(() => {
    const q = dashQ.trim().toLowerCase()
    return EMPRESAS_FECHAMENTO.filter((emp) => {
      if (q && !emp.toLowerCase().includes(q)) return false
      if (dashFilter === 'pendencia' && !empresaTemPendencia(map, emp)) return false
      if (dashFilter === 'completas' && !empresa100(map, emp)) return false
      return true
    })
  }, [dashFilter, dashQ, map])

  const empresasEtapa = useMemo(() => {
    if (tab === 'dashboard') return []
    const q = etapaQ.trim().toLowerCase()
    return EMPRESAS_FECHAMENTO.filter((emp) => {
      if (q && !emp.toLowerCase().includes(q)) return false
      const st = getStatus(map, tab, slugEmpresa(emp))
      if (etapaFilter === 'nao' && st.liberado) return false
      if (etapaFilter === 'sim' && !st.liberado) return false
      return true
    })
  }, [etapaFilter, etapaQ, map, tab])

  const feed = useMemo(() => {
    const items: {
      empresa: string
      etapa: EtapaFechamentoId
      liberado: boolean
      at: string
      by: string
    }[] = []
    for (const emp of EMPRESAS_FECHAMENTO) {
      const slug = slugEmpresa(emp)
      for (const et of ETAPAS_FECHAMENTO) {
        const st = getStatus(map, et.id, slug)
        if (!st.updated_at) continue
        items.push({
          empresa: emp,
          etapa: et.id,
          liberado: st.liberado,
          at: st.updated_at,
          by: autorLabel(st),
        })
      }
    }
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8)
  }, [map])

  const pendenciasPorEtapa = useMemo(() => {
    return ETAPAS_FECHAMENTO.map((et) => ({
      ...et,
      pendentes: EMPRESAS_FECHAMENTO.filter(
        (emp) => !getStatus(map, et.id, slugEmpresa(emp)).liberado,
      ),
    }))
  }, [map])

  const undo = async () => {
    if (!toast?.previous.length || !canWrite) return
    const previous = toast.previous
    setToast(null)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    applyLocal(previous)
    try {
      const rows = await apiFetch<ControleFechamentoItem[]>(
        '/api/controle-fechamento/desfazer',
        {
          method: 'POST',
          body: JSON.stringify({ items: previous }),
        },
      )
      mergeServer(rows)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Falha ao desfazer')
      void load({ soft: true })
    }
  }

  const liberarExibidas = async () => {
    if (tab === 'dashboard' || !canWrite) return
    const pending = empresasEtapa.filter(
      (emp) => !getStatus(map, tab, slugEmpresa(emp)).liberado,
    )
    if (!pending.length) {
      setDlgOpen(false)
      return
    }
    const items: ControleFechamentoUpsert[] = pending.map((emp) => {
      const slug = slugEmpresa(emp)
      const curr = getStatus(map, tab, slug)
      return {
        competencia,
        etapa: tab,
        empresa_slug: slug,
        empresa: emp,
        liberado: true,
        obs: curr.obs,
      }
    })
    const previous = items.map((item) => ({ ...item, liberado: false }))
    setDlgOpen(false)
    await writeItems(
      items,
      previous,
      `${items.length} empresa(s) liberada(s)`,
      'lote',
    )
  }

  const copyExcel = async () => {
    try {
      await navigator.clipboard.writeText(matrizTsv(map))
      showToast('Matriz copiada para a área de transferência', [])
    } catch {
      setError('Não foi possível copiar a matriz')
    }
  }

  const mesLabel = formatCompetencia(competencia)

  return (
    <div className="cf-root space-y-4">
      <header className="cf-hero rounded-2xl px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
              Fechamento de {mesLabel}
            </h1>
            <p className="mt-1 text-sm text-white/85">
              {empresasOk} de {EMPRESAS_FECHAMENTO.length} empresas com as 4 etapas
              liberadas
            </p>
          </div>
          <GlassMonthPicker
            value={month}
            onChange={setMonth}
            ariaLabel="Competência"
            align="right"
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className="cf-kpi rounded-xl p-3 text-left"
          >
            <p className="text-xs font-medium text-white/80">Geral</p>
            <p className="mt-1 text-2xl font-semibold text-white">{pct}%</p>
            <p className="text-xs text-white/75">
              {liberados} de {TOTAL_ETAPAS} etapas liberadas
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${pct}%` }}
              />
            </div>
          </button>
          {ETAPAS_FECHAMENTO.map((et) => {
            const ok = countLiberadosEtapa(map, et.id)
            const pend = EMPRESAS_FECHAMENTO.length - ok
            const ep = Math.round((ok / EMPRESAS_FECHAMENTO.length) * 100)
            return (
              <button
                key={et.id}
                type="button"
                onClick={() => setTab(et.id)}
                className="cf-kpi rounded-xl p-3 text-left"
              >
                <p className="text-xs font-medium text-white/80">{et.nome}</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {ok}/{EMPRESAS_FECHAMENTO.length}
                </p>
                <p className="text-xs text-white/75">
                  {pend} pendência{pend === 1 ? '' : 's'}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-white"
                    style={{ width: `${ep}%` }}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </header>

      <nav className="glass-panel flex flex-wrap gap-1 p-1">
        <TabBtn
          active={tab === 'dashboard'}
          onClick={() => setTab('dashboard')}
          label="Dashboard"
        />
        {ETAPAS_FECHAMENTO.map((et) => {
          const pend =
            EMPRESAS_FECHAMENTO.length - countLiberadosEtapa(map, et.id)
          return (
            <TabBtn
              key={et.id}
              active={tab === et.id}
              onClick={() => setTab(et.id)}
              label={et.nome}
              badge={pend > 0 ? pend : undefined}
            />
          )
        })}
      </nav>

      {(error || readOnlyNote || loading) && (
        <div className="cf-note rounded-xl px-3 py-2 text-sm">
          {loading && (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </span>
          )}
          {!loading && error && <span>{error}</span>}
          {!loading && !error && readOnlyNote && (
            <span>Modo somente leitura — você não pode alterar o status.</span>
          )}
        </div>
      )}

      {tab === 'dashboard' ? (
        <DashboardView
          map={map}
          empresas={empresasDash}
          dashQ={dashQ}
          setDashQ={setDashQ}
          dashFilter={dashFilter}
          setDashFilter={setDashFilter}
          canWrite={canWrite}
          busyKey={busyKey}
          onToggle={toggleCelula}
          onCopy={copyExcel}
          feed={feed}
          pendencias={pendenciasPorEtapa}
          onGotoEtapa={setTab}
        />
      ) : (
        <EtapaView
          etapa={tab}
          map={map}
          empresas={empresasEtapa}
          q={etapaQ}
          setQ={setEtapaQ}
          filter={etapaFilter}
          setFilter={setEtapaFilter}
          canWrite={canWrite}
          busyKey={busyKey}
          onToggle={(emp) => toggleCelula(emp, tab)}
          onSaveObs={(emp, obs) => saveObs(emp, tab, obs)}
          onLiberarClick={() => setDlgOpen(true)}
        />
      )}

      {toast && (
        <div className="cf-toast fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-3 text-sm shadow-lg">
          <span>{toast.message}</span>
          {toast.previous.length > 0 && canWrite && (
            <button
              type="button"
              onClick={() => void undo()}
              className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
            >
              <Undo2 className="h-3.5 w-3.5" /> Desfazer
            </button>
          )}
          <button
            type="button"
            aria-label="Fechar"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {dlgOpen && tab !== 'dashboard' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="glass-panel max-w-md space-y-4 p-5">
            <h2 className="text-lg font-semibold">Liberar as exibidas?</h2>
            <p className="text-sm text-[color:var(--color-muted)]">
              Todas as empresas pendentes listadas com o filtro atual serão
              marcadas como liberadas nesta etapa.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm"
                onClick={() => setDlgOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rounded-lg bg-[color:var(--color-ink)] px-3 py-2 text-sm font-medium text-white"
                onClick={() => void liberarExibidas()}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function TabBtn({
  active,
  onClick,
  label,
  badge,
}: {
  active: boolean
  onClick: () => void
  label: string
  badge?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
        active
          ? 'bg-[color:var(--color-ink)] text-white'
          : 'text-[color:var(--color-muted)] hover:bg-black/5 dark:hover:bg-white/5'
      }`}
    >
      {label}
      {badge != null && (
        <span className="cf-badge rounded-full px-1.5 text-[11px] font-semibold">
          {badge}
        </span>
      )}
    </button>
  )
}

function DashboardView({
  map,
  empresas,
  dashQ,
  setDashQ,
  dashFilter,
  setDashFilter,
  canWrite,
  busyKey,
  onToggle,
  onCopy,
  feed,
  pendencias,
  onGotoEtapa,
}: {
  map: Map<string, StatusMapItem>
  empresas: readonly string[]
  dashQ: string
  setDashQ: (v: string) => void
  dashFilter: DashFilter
  setDashFilter: (v: DashFilter) => void
  canWrite: boolean
  busyKey: string | null
  onToggle: (empresa: string, etapa: EtapaFechamentoId) => void
  onCopy: () => void
  feed: {
    empresa: string
    etapa: EtapaFechamentoId
    liberado: boolean
    at: string
    by: string
  }[]
  pendencias: {
    id: EtapaFechamentoId
    nome: string
    ab: string
    pendentes: string[]
  }[]
  onGotoEtapa: (t: TabFechamento) => void
}) {
  return (
    <div className="space-y-4">
      <div className="glass-panel space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={dashQ}
            onChange={(e) => setDashQ(e.target.value)}
            placeholder="Buscar empresa…"
            className="min-h-11 flex-1 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--control-bg)] px-3 text-sm"
          />
          <select
            value={dashFilter}
            onChange={(e) => setDashFilter(e.target.value as DashFilter)}
            className="min-h-11 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--control-bg)] px-3 text-sm"
          >
            <option value="todas">Todas</option>
            <option value="pendencia">Com pendência</option>
            <option value="completas">100% liberadas</option>
          </select>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[color:var(--color-line)] px-3 text-sm font-medium"
          >
            <ClipboardCopy className="h-4 w-4" /> Copiar para Excel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="cf-matrix w-full min-w-[36rem] border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] bg-[color:var(--color-panel)] px-2 py-2 text-left font-semibold">
                  Empresa
                </th>
                {ETAPAS_FECHAMENTO.map((et) => (
                  <th key={et.id} className="px-2 py-2 text-center font-semibold">
                    <button
                      type="button"
                      className="hover:underline"
                      onClick={() => onGotoEtapa(et.id)}
                    >
                      {et.ab}
                    </button>
                  </th>
                ))}
                <th className="cf-total-col px-2 py-2 text-center font-semibold">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {empresas.map((emp) => {
                const slug = slugEmpresa(emp)
                const total = ETAPAS_FECHAMENTO.filter((et) =>
                  getStatus(map, et.id, slug).liberado,
                ).length
                return (
                  <tr key={emp}>
                    <td className="sticky left-0 z-[1] bg-[color:var(--color-panel)] px-2 py-1.5 font-medium">
                      {emp}
                    </td>
                    {ETAPAS_FECHAMENTO.map((et) => {
                      const st = getStatus(map, et.id, slug)
                      const key = chaveStatus(et.id, slug)
                      return (
                        <td key={et.id} className="px-1 py-1 text-center">
                          <button
                            type="button"
                            disabled={!canWrite || busyKey === key}
                            aria-label={`${emp} · ${et.nome}: ${
                              st.liberado ? 'Liberado' : 'Não liberado'
                            }`}
                            onClick={() => onToggle(emp, et.id)}
                            className={`cf-cell inline-flex h-11 w-11 items-center justify-center rounded-lg text-base font-semibold ${
                              st.liberado ? 'cf-cell-ok' : 'cf-cell-pend'
                            } ${!canWrite ? 'cursor-default opacity-90' : ''}`}
                          >
                            {st.liberado ? <Check className="h-4 w-4" /> : '–'}
                          </button>
                        </td>
                      )
                    })}
                    <td className="cf-total-col px-2 py-1.5 text-center tabular-nums">
                      {total}/4
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {empresas.length === 0 && (
            <p className="py-6 text-center text-sm text-[color:var(--color-muted)]">
              Nenhuma empresa neste filtro.
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass-panel p-4">
          <h2 className="text-sm font-semibold">Últimas alterações</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {feed.length === 0 && (
              <li className="text-[color:var(--color-muted)]">
                Ainda não há alterações nesta competência.
              </li>
            )}
            {feed.map((f) => {
              const et = ETAPAS_FECHAMENTO.find((e) => e.id === f.etapa)
              return (
                <li
                  key={`${f.empresa}-${f.etapa}-${f.at}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color:var(--color-line)] pb-2 last:border-0"
                >
                  <span>
                    <strong>{f.empresa}</strong> · {et?.ab ?? f.etapa} →{' '}
                    {f.liberado ? 'Liberado' : 'Não liberado'}
                  </span>
                  <span className="text-xs text-[color:var(--color-muted)]">
                    {f.by} · {formatWhen(f.at)}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="glass-panel p-4">
          <h2 className="text-sm font-semibold">Pendências por etapa</h2>
          <div className="mt-3 space-y-3 text-sm">
            {pendencias.map((p) => (
              <div key={p.id}>
                <button
                  type="button"
                  className="font-medium hover:underline"
                  onClick={() => onGotoEtapa(p.id)}
                >
                  {p.nome}{' '}
                  <span className="cf-badge ml-1 rounded-full px-1.5 text-[11px]">
                    {p.pendentes.length}
                  </span>
                </button>
                <p className="mt-1 text-[color:var(--color-muted)]">
                  {p.pendentes.length === 0
                    ? 'Nenhuma pendência'
                    : p.pendentes.slice(0, 8).join(', ') +
                      (p.pendentes.length > 8
                        ? ` +${p.pendentes.length - 8}`
                        : '')}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function EtapaView({
  etapa,
  map,
  empresas,
  q,
  setQ,
  filter,
  setFilter,
  canWrite,
  busyKey,
  onToggle,
  onSaveObs,
  onLiberarClick,
}: {
  etapa: EtapaFechamentoId
  map: Map<string, StatusMapItem>
  empresas: readonly string[]
  q: string
  setQ: (v: string) => void
  filter: EtapaFilter
  setFilter: (v: EtapaFilter) => void
  canWrite: boolean
  busyKey: string | null
  onToggle: (empresa: string) => void
  onSaveObs: (empresa: string, obs: string) => void
  onLiberarClick: () => void
}) {
  const meta = ETAPAS_FECHAMENTO.find((e) => e.id === etapa)!
  const ok = countLiberadosEtapa(map, etapa)
  const pct = Math.round((ok / EMPRESAS_FECHAMENTO.length) * 100)
  const pendentesVisiveis = empresas.filter(
    (emp) => !getStatus(map, etapa, slugEmpresa(emp)).liberado,
  ).length

  return (
    <div className="glass-panel space-y-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{meta.nome}</h2>
          <p className="text-sm text-[color:var(--color-muted)]">
            {ok} de {EMPRESAS_FECHAMENTO.length} liberadas · {pct}%
          </p>
          <div className="mt-2 h-2 w-48 max-w-full overflow-hidden rounded-full bg-[color:var(--color-line)]">
            <div
              className="h-full rounded-full bg-[color:var(--color-ink)]"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        {canWrite && (
          <button
            type="button"
            disabled={pendentesVisiveis === 0}
            onClick={onLiberarClick}
            className="min-h-11 rounded-xl bg-[color:var(--color-ink)] px-4 text-sm font-medium text-white disabled:opacity-40"
          >
            Liberar as exibidas ({pendentesVisiveis})
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar empresa…"
          className="min-h-11 flex-1 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--control-bg)] px-3 text-sm"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as EtapaFilter)}
          className="min-h-11 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--control-bg)] px-3 text-sm"
        >
          <option value="todos">Todos</option>
          <option value="nao">Não liberado</option>
          <option value="sim">Liberado</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="cf-etapa-table w-full min-w-[40rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[color:var(--color-line)] text-left">
              <th className="px-2 py-2 font-semibold">Empresa</th>
              <th className="px-2 py-2 font-semibold">Status</th>
              <th className="px-2 py-2 font-semibold">Observação</th>
              <th className="px-2 py-2 font-semibold">Atualizado</th>
            </tr>
          </thead>
          <tbody>
            {empresas.map((emp) => {
              const slug = slugEmpresa(emp)
              const st = getStatus(map, etapa, slug)
              const key = chaveStatus(etapa, slug)
              return (
                <tr
                  key={emp}
                  className="cf-etapa-row border-b border-[color:var(--color-line)]"
                >
                  <td className="px-2 py-2 font-medium" data-label="Empresa">
                    {emp}
                  </td>
                  <td className="px-2 py-2" data-label="Status">
                    <button
                      type="button"
                      disabled={!canWrite || busyKey === key}
                      onClick={() => onToggle(emp)}
                      className={`inline-flex min-h-11 min-w-[8.5rem] items-center justify-center gap-1 rounded-xl px-3 text-sm font-semibold ${
                        st.liberado ? 'cf-cell-ok' : 'cf-cell-pend'
                      }`}
                    >
                      {st.liberado ? (
                        <>
                          <Check className="h-4 w-4" /> Liberado
                        </>
                      ) : (
                        'Não liberado'
                      )}
                    </button>
                  </td>
                  <td className="px-2 py-2" data-label="Observação">
                    <ObsInput
                      syncKey={st.updated_at ?? ''}
                      initial={st.obs}
                      disabled={!canWrite}
                      onCommit={(value) => onSaveObs(emp, value)}
                    />
                  </td>
                  <td
                    className="px-2 py-2 text-xs text-[color:var(--color-muted)]"
                    data-label="Atualizado"
                  >
                    {st.updated_at
                      ? `${autorLabel(st)} · ${formatWhen(st.updated_at)}`
                      : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {empresas.length === 0 && (
          <p className="py-6 text-center text-sm text-[color:var(--color-muted)]">
            Nenhuma empresa neste filtro.
          </p>
        )}
      </div>
    </div>
  )
}

function ObsInput({
  syncKey,
  initial,
  disabled,
  onCommit,
}: {
  syncKey: string
  initial: string
  disabled: boolean
  onCommit: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setValue(initial)
  }, [initial, syncKey])

  return (
    <input
      type="text"
      value={value}
      disabled={disabled}
      maxLength={500}
      onFocus={() => {
        focused.current = true
      }}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        focused.current = false
        onCommit(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur()
        }
      }}
      placeholder="Observação…"
      className="min-h-11 w-full min-w-[12rem] rounded-xl border border-[color:var(--color-line)] bg-[color:var(--control-bg)] px-3 text-sm disabled:opacity-70"
    />
  )
}
