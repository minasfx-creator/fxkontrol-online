CREATE TABLE public.pyro_equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  equipment_id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, equipment_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pyro_equipment TO authenticated;
GRANT ALL ON public.pyro_equipment TO service_role;

ALTER TABLE public.pyro_equipment ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own equipment" ON public.pyro_equipment
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own equipment" ON public.pyro_equipment
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own equipment" ON public.pyro_equipment
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own equipment" ON public.pyro_equipment
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER update_pyro_equipment_updated_at
  BEFORE UPDATE ON public.pyro_equipment
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();