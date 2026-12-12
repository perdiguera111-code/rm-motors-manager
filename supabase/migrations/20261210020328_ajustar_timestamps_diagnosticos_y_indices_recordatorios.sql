DROP TRIGGER IF EXISTS diagnosticos_validar_relaciones ON public.diagnosticos;
CREATE TRIGGER diagnosticos_validar_relaciones
  BEFORE INSERT OR UPDATE
  ON public.diagnosticos
  FOR EACH ROW EXECUTE FUNCTION public.validar_relaciones_diagnostico();

CREATE INDEX IF NOT EXISTS recordatorios_cliente_idx ON public.recordatorios(cliente_id) WHERE cliente_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS recordatorios_creado_por_idx ON public.recordatorios(creado_por);
