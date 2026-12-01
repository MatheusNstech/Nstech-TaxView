-- Controle de fechamento: liberação empresa × etapa por competência.
-- Escrita via FastAPI (service_role). SELECT só para admin/user (não diretor).

CREATE TABLE IF NOT EXISTS public.controle_fechamento_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competencia date NOT NULL,
  etapa text NOT NULL
    CHECK (etapa IN ('faturamento', 'apuracao', 'provisao', 'piscofins')),
  empresa_slug text NOT NULL,
  empresa text NOT NULL,
  liberado boolean NOT NULL DEFAULT false,
  obs text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT controle_fechamento_status_unique
    UNIQUE (competencia, etapa, empresa_slug)
);

CREATE INDEX IF NOT EXISTS idx_controle_fechamento_competencia
  ON public.controle_fechamento_status (competencia DESC);

CREATE INDEX IF NOT EXISTS idx_controle_fechamento_updated_at
  ON public.controle_fechamento_status (updated_at DESC);

DROP TRIGGER IF EXISTS trg_controle_fechamento_updated_at
  ON public.controle_fechamento_status;
CREATE TRIGGER trg_controle_fechamento_updated_at
  BEFORE UPDATE ON public.controle_fechamento_status
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.controle_fechamento_status ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS controle_fechamento_select ON public.controle_fechamento_status;
CREATE POLICY controle_fechamento_select ON public.controle_fechamento_status
  FOR SELECT TO authenticated
  USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'user')
  );

GRANT SELECT ON public.controle_fechamento_status TO authenticated;
GRANT ALL ON public.controle_fechamento_status TO service_role;
