/** Snapshot HTML estático do controle de fechamento para compartilhar. */

import {
  EMPRESAS_FECHAMENTO,
  ETAPAS_FECHAMENTO,
  TOTAL_ETAPAS,
  TOTAL_ETAPAS_POR_EMPRESA,
  countEmpresasCompletas,
  countLiberados,
  countLiberadosEtapa,
  getStatus,
  slugEmpresa,
  type StatusMapItem,
} from './controleFechamento'
import { formatCompetencia } from './format'

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildControleFechamentoHtml(
  map: Map<string, StatusMapItem>,
  competencia: string,
): string {
  const mesLabel = formatCompetencia(competencia)
  const liberados = countLiberados(map)
  const pct = Math.round((liberados / TOTAL_ETAPAS) * 100)
  const empresasOk = countEmpresasCompletas(map)
  const geradoEm = new Date().toLocaleString('pt-BR')

  const kpiCards = ETAPAS_FECHAMENTO.map((et) => {
    const ok = countLiberadosEtapa(map, et.id)
    const pend = EMPRESAS_FECHAMENTO.length - ok
    const ep = Math.round((ok / EMPRESAS_FECHAMENTO.length) * 100)
    return `<div class="kpi">
      <div class="kpi-label">${esc(et.nome)}</div>
      <div class="kpi-value">${ok}/${EMPRESAS_FECHAMENTO.length}</div>
      <div class="kpi-sub">${pend} pendência${pend === 1 ? '' : 's'} · ${ep}%</div>
      <div class="bar"><span style="width:${ep}%"></span></div>
    </div>`
  }).join('')

  const matrixHead = ETAPAS_FECHAMENTO.map(
    (et) => `<th>${esc(et.nome)}</th>`,
  ).join('')

  const matrixRows = EMPRESAS_FECHAMENTO.map((emp) => {
    const slug = slugEmpresa(emp)
    const cells = ETAPAS_FECHAMENTO.map((et) => {
      const ok = getStatus(map, et.id, slug).liberado
      return `<td class="${ok ? 'ok' : 'pend'}">${ok ? '✓' : '–'}</td>`
    }).join('')
    const total = ETAPAS_FECHAMENTO.filter((et) =>
      getStatus(map, et.id, slug).liberado,
    ).length
    return `<tr>
      <td class="emp">${esc(emp)}</td>
      ${cells}
      <td class="total">${total}/${TOTAL_ETAPAS_POR_EMPRESA}</td>
    </tr>`
  }).join('')

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Fechamento de ${esc(mesLabel)} — snapshot</title>
<style>
  :root {
    --brand: #ff3d03;
    --ok: #16a34a;
    --pend: #64748b;
    --pend-bg: #e2e8f0;
    --ink: #212b36;
    --muted: #637381;
    --line: #e5e7eb;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, sans-serif;
    color: var(--ink);
    background: #f4f6f8;
    line-height: 1.45;
  }
  .hero {
    background:
      radial-gradient(120% 90% at 100% 0%, rgb(255 255 255 / 0.22) 0%, transparent 55%),
      linear-gradient(135deg, #ff6233 0%, #ff3d03 42%, #c22e00 100%);
    color: #fff;
    padding: 1.25rem 1.5rem 1.5rem;
  }
  .hero h1 { margin: 0; font-size: 1.5rem; }
  .hero p { margin: 0.35rem 0 0; opacity: 0.9; font-size: 0.9rem; }
  .wrap { padding: 1rem 1.5rem 2rem; max-width: 1200px; margin: 0 auto; }
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    align-items: stretch;
    gap: 0.75rem;
    margin-top: 1rem;
  }
  .kpi {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 9rem;
    background: rgb(255 255 255 / 0.16);
    border: 1px solid rgb(255 255 255 / 0.25);
    border-radius: 0.75rem;
    padding: 0.75rem;
  }
  .kpi-label {
    min-height: 2.625rem;
    font-size: 0.75rem;
    opacity: 0.9;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
  .kpi-value { font-size: 1.15rem; font-weight: 700; margin-top: 0.2rem; line-height: 1; }
  .kpi-sub { font-size: 0.7rem; opacity: 0.85; margin-top: 0.25rem; }
  .bar {
    margin-top: auto;
    height: 0.35rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.25);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: #fff;
  }
  .card {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 1rem;
    padding: 1rem;
    margin-top: 1rem;
  }
  .card h2 { margin: 0 0 0.75rem; font-size: 1rem; }
  .meta {
    font-size: 0.8rem;
    color: var(--muted);
    margin-bottom: 0.75rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8rem;
  }
  th, td {
    border-bottom: 1px solid var(--line);
    padding: 0.45rem 0.4rem;
    text-align: center;
  }
  th {
    font-size: 0.72rem;
    line-height: 1.25;
    max-width: 6.5rem;
    vertical-align: bottom;
  }
  th:first-child, td.emp { text-align: left; font-weight: 600; max-width: none; }
  td.ok {
    color: #fff;
    background: var(--ok);
    font-weight: 700;
  }
  td.pend {
    color: var(--pend);
    background: var(--pend-bg);
  }
  td.total { font-variant-numeric: tabular-nums; }
  .note {
    margin-top: 1rem;
    font-size: 0.8rem;
    color: var(--muted);
  }
  @media print {
    body { background: #fff; }
    .hero { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <header class="hero">
    <h1>Fechamento de ${esc(mesLabel)}</h1>
    <p>${empresasOk} de ${EMPRESAS_FECHAMENTO.length} empresas com as ${TOTAL_ETAPAS_POR_EMPRESA} etapas liberadas</p>
    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">Geral</div>
        <div class="kpi-value">${pct}%</div>
        <div class="kpi-sub">${liberados} de ${TOTAL_ETAPAS} etapas liberadas</div>
        <div class="bar"><span style="width:${pct}%"></span></div>
      </div>
      ${kpiCards}
    </div>
  </header>
  <main class="wrap">
    <p class="meta">Snapshot estático gerado em ${esc(geradoEm)} · somente leitura · TaxView</p>
    <section class="card">
      <h2>Mapa por empresa</h2>
      <div style="overflow-x:auto">
        <table>
          <thead>
            <tr>
              <th>Empresa</th>
              ${matrixHead}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows}
          </tbody>
        </table>
      </div>
    </section>
    <p class="note">Este arquivo não atualiza sozinho. Gere um novo snapshot no TaxView quando precisar de dados atualizados.</p>
  </main>
</body>
</html>`
}

export function downloadControleFechamentoHtml(
  map: Map<string, StatusMapItem>,
  competencia: string,
): void {
  const html = buildControleFechamentoHtml(map, competencia)
  const month = competencia.slice(0, 7)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `fechamento-${month}.html`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
