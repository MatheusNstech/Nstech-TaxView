# Controle de Faturamento — Documentação de desenvolvimento

**Página publicada:** https://claude.ai/artifact/3hS9wgbeN9h5CSiMYaSYRr
**Competência inicial:** Novembro/2026 (`2026-11`)
**Data de criação:** 01/12/2026
**Arquivo-fonte:** `index.html` (página única, sem build)

---

## 1. Objetivo

Substituir o controle do fechamento mensal, que hoje é feito em Excel, por uma página web compartilhada. Nela, toda a equipe vê e atualiza em tempo real o status de liberação de cada empresa do grupo em 4 etapas:

| Etapa | ID interno | Abreviação no dashboard |
|---|---|---|
| Faturamento | `faturamento` | Fat. |
| Apuração | `apuracao` | Apur. |
| Provisão Cutoff | `provisao` | Prov. |
| Apuração PIS/COFINS | `piscofins` | PIS/COF |

Cada combinação empresa × etapa tem um destes status: **Liberado** ou **Não liberado**.

## 2. Empresas (35)

ATS, BGM, BPS, BRK, BSOFT, BUONNY, BUONNY Filial, COMPROVEI, DATAMEX, FUSION, GBM Consultoria, GBM Logística, GRIDNET, HIVELOG, IAMTECH, KMM, KMM - ATUA, KMM -SIGNA, LogOne(KMM), MAG, MULTISOFTWARE, nstech S.A, NSKOTE, NSPedágio, nstech FS, NSTECH GR, nstech MK, ONISYS, OPEN, OTIMIZY, QUALP, ROUTEASY, RUNTEC, TRÁFEGUS, TRIZY.

Total: 35 empresas × 4 etapas = **140 itens de controle por competência**.

A lista fica fixa no código (constante `EMP`). Para incluir ou remover uma empresa, edite o array e publique de novo. Cada empresa recebe um *slug* gerado automaticamente: sem acento, em minúsculas, com hífens no lugar de espaços e símbolos. Exemplos: `NSPedágio` → `nspedagio` e `LogOne(KMM)` → `logone-kmm`.

> **Atenção:** se você renomear uma empresa, o slug muda e o status já gravado dela deixa de aparecer, porque fica preso ao slug antigo.

## 3. Arquitetura

- **Front-end:** um único `index.html` com HTML, CSS e JavaScript puros, sem frameworks. As fontes (Outfit e Inter) vêm do Google Fonts.
- **Hospedagem:** artifact do Claude (claude.ai). A página nasce privada e o dono a compartilha pelo menu *Share*.
- **Persistência:** capability `db` do artifact, um banco de documentos JSON em tempo real, compartilhado entre todos os usuários da página.
- **Identidade:** capability `user`, com o escopo `profile`, para registrar quem alterou cada item e mostrar o nome dessa pessoa.

### Declaração de capabilities

```json
{
  "db": { "rules": [ { "path": "", "read": "view", "write": "interact" } ] },
  "user": { "scopes": ["profile"] }
}
```

- `read: "view"`: todos com acesso à página leem os dados.
- `write: "interact"`: só quem tem acesso de **Colaborador** ou superior altera os dados. Leitores e Comentadores só visualizam.

## 4. Modelo de dados

**Coleção:** `periodos/{AAAA-MM}/status`
Exemplo: `periodos/2026-11/status`

**ID do documento:** `{etapa}__{slug-da-empresa}`
Exemplo: `faturamento__buonny-filial`

**Campos do documento:**

| Campo | Tipo | Descrição |
|---|---|---|
| `etapa` | string | ID da etapa (`faturamento`, `apuracao`, `provisao` ou `piscofins`) |
| `empresa` | string | Nome de exibição da empresa |
| `liberado` | boolean | `true` = Liberado, `false` = Não liberado |
| `obs` | string | Observação livre (até 500 caracteres) |
| `by` | string | ID opaco do usuário que fez a última alteração |
| `at` | string | Data e hora ISO 8601 da última alteração |

Exemplo:

```json
{
  "etapa": "faturamento",
  "empresa": "BGM",
  "liberado": true,
  "obs": "NFs conferidas",
  "by": "u_abc123",
  "at": "2026-12-01T13:02:11.000Z"
}
```

**Regras de negócio:**
- Um documento que não existe é tratado como **Não liberado**, sem observação. A base começa vazia e não precisa de carga inicial.
- Cada competência tem sua própria coleção. Trocar o mês no seletor muda a coleção lida.
- O nome de quem alterou não é gravado na base, só o ID. O nome é resolvido na hora da exibição, por `user.profiles()`.

## 5. Telas

### 5.1 Faixa superior (todas as telas)
- Título dinâmico: "Fechamento de {Mês Ano}".
- Subtítulo: quantas empresas estão com as 4 etapas liberadas.
- Seletor de competência (`<input type="month">`).
- Cartão principal com o % geral liberado e a contagem "X de 140 etapas liberadas".
- Um cartão por etapa com "X/35", uma barra de progresso e o número de pendências. Clicar num cartão abre a aba da etapa.

### 5.2 Abas (navegação fixa no topo)
Dashboard · Faturamento · Apuração · Provisão Cutoff · Apuração PIS/COFINS. Cada aba de etapa mostra um contador laranja de pendências.

A navegação usa a âncora da URL (`#dashboard`, `#faturamento`, `#apuracao`, `#provisao`, `#piscofins`), então dá para mandar o link direto de uma aba.

### 5.3 Dashboard
- **Mapa por empresa:** uma matriz com as empresas nas linhas e as 4 etapas nas colunas.
  - Célula azul-escura com ✓ = Liberado. Célula laranja com "–" = Não liberado.
  - Um clique na célula troca o status, para quem tem permissão de escrita.
  - Coluna "Total" com X/4 (escondida em telas estreitas).
  - Busca por nome e filtro: Todas, Com pendência ou 100% liberadas.
- **Copiar para Excel:** copia a matriz separada por tabulação para colar direto numa planilha.
- **Últimas alterações:** as 8 mudanças mais recentes, com empresa, etapa, novo status, autor e data/hora.
- **Pendências por etapa:** as empresas ainda não liberadas em cada etapa.

### 5.4 Aba de etapa
- Cabeçalho com "X de 35 liberadas", o % concluído e uma barra de progresso.
- Busca e filtro por status (Todos, Não liberado ou Liberado).
- Tabela com as colunas Empresa | Status (botão que alterna) | Observação (campo de texto) | Atualizado (autor e data/hora).
- A observação é salva quando o campo perde o foco ou quando você aperta Enter.
- **Liberar as exibidas:** libera de uma vez todas as empresas pendentes que aparecem com o filtro atual. Pede confirmação num diálogo próprio da página.

### 5.5 Feedback
- Um aviso (toast) com o botão **Desfazer** aparece depois de cada alteração e some em 6 segundos. Na liberação em lote, um único Desfazer reverte todas.
- Uma faixa laranja de aviso aparece nestes casos: carregando, base sem resposta por 10 s, erro de leitura ou gravação, usuário só de leitura, ou modo de demonstração (base indisponível).

## 6. Comportamentos técnicos importantes

| Tema | Implementação |
|---|---|
| Tempo real | Uma única assinatura `onSnapshot` na coleção da competência. Ela é refeita só quando o mês muda. |
| Atualização otimista | O estado local muda na hora. Se a gravação falha, volta ao valor anterior. |
| Concorrência | Gravações no mesmo documento entram numa fila (`queue`) e rodam uma de cada vez. Na mesma etapa e empresa vale a última gravação. |
| Permissão | `user.can("data.write")`: se vier `false`, a tela fica só de leitura. Se uma gravação voltar com `invalid_argument`, a tela também passa a ser só de leitura. |
| Timeout | Se a base não responder em 10 s, aparece um aviso de dados possivelmente desatualizados. A página não recarrega sozinha. |
| Foco ao re-renderizar | Se outro usuário alterar algo enquanto você digita uma observação, o foco, o texto e a posição do cursor são preservados. |
| Segurança (XSS) | Todo texto vindo da base passa pela função `esc()` antes de entrar no HTML. |
| Responsivo | Abaixo de 900px os cartões ficam em 2 colunas e o dashboard em 1. Abaixo de 600px a tabela da etapa vira lista empilhada e a matriz esconde a coluna Total. |
| Tema | Claro e escuro automáticos (`light-dark()`), respeitando `data-theme` do Claude. |
| Acessibilidade | Alvos de toque de 44px, foco visível em laranja, `aria-label` em cada célula da matriz e animação desligada com `prefers-reduced-motion`. |

## 7. Identidade visual

| Elemento | Valor |
|---|---|
| Faixa superior | Azul-céu `#4fb3e8` (noite: `#12385a`) |
| Tinta / Liberado | `#10223a` (no escuro, o Liberado usa `#4fb3e8`) |
| Pendência | Laranja `#ff7a1a`, fundo `#fff1e6` |
| Títulos | Outfit 600–700 |
| Texto | Inter 400–600, 16px |

## 8. Estrutura do código (`index.html`)

```
<head>
  CSS (variáveis de tema, layout, matriz, tabela, toast, diálogo, media queries)
<body>
  header.top        → título, seletor de competência, #kpis
  nav               → #tabs
  .note             → avisos
  section#v-dashboard → matriz (#mxh/#mxb), #feed, #pendL
  section#v-etapa     → cabeçalho, filtros, tabela #eB
  .toast / dialog#dlg
  <script>
    EMP, ET               constantes (empresas e etapas)
    slug(), esc(), K()    utilitários
    render()              desenha faixa, abas e a view atual
    renderDash()          matriz, últimas alterações, pendências
    renderEtapa()         tabela da etapa
    write()/restore()     gravação otimista e desfazer
    queue()               fila por documento
    sub()                 assinatura onSnapshot da competência
    resolveNames()        nomes dos autores via user.profiles()
    route()               navegação por #hash
    listeners             clique, change, filtros, lote, copiar
    init                  claude.use("db"/"user"), permissão, sub()
```

## 9. Como manter e evoluir

- **Novo mês:** não exige mudança no código. Basta escolher o mês no seletor, e a nova competência começa toda como "Não liberado". Para a página abrir num mês diferente, mude `periodo` e o `value` do `<input id="per">`.
- **Nova empresa:** acrescente o nome ao array `EMP` e publique de novo.
- **Nova etapa:** acrescente um item em `ET` (`id`, `nome`, `ab`). A matriz, os cartões e as abas se ajustam sozinhos.
- **Ideias para depois:**
  - responsável por empresa;
  - prazo (SLA) por etapa;
  - histórico completo de alterações;
  - status intermediário ("Em análise");
  - travar a competência depois do fechamento (com uma regra `write: "admin"` no caminho do período).

## 10. Compartilhamento

1. Abra o link da página e clique em **Share**.
2. Adicione as pessoas ou a organização.
3. Dê o nível **Colaborador** a quem vai atualizar status e o nível **Leitor** a quem só consulta.
4. Quem for acessar precisa estar logado no Claude.
