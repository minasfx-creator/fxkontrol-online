CREATE TABLE public.operator_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  real_fire_enabled boolean NOT NULL DEFAULT false,
  granted_by uuid,
  granted_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.operator_authorizations TO authenticated;
GRANT ALL ON public.operator_authorizations TO service_role;

ALTER TABLE public.operator_authorizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own authorization"
ON public.operator_authorizations FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage authorizations"
ON public.operator_authorizations FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER operator_authorizations_updated_at
BEFORE UPDATE ON public.operator_authorizations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.is_real_fire_authorized(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.operator_authorizations
    WHERE user_id = uid AND real_fire_enabled = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_real_fire_authorized(uuid) TO authenticated;