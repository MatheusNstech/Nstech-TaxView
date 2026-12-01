-- Amplia etapas do controle de fechamento (4 → 8).

ALTER TABLE public.controle_fechamento_status
  DROP CONSTRAINT IF EXISTS controle_fechamento_status_etapa_check;

ALTER TABLE public.controle_fechamento_status
  ADD CONSTRAINT controle_fechamento_status_etapa_check
  CHECK (
    etapa IN (
      'faturamento',
      'apuracao',
      'provisao',
      'piscofins',
      'cprb',
      'rec_fin_piscofins',
      'irpj_csll',
      'apuracao_importacao'
    )
  );
