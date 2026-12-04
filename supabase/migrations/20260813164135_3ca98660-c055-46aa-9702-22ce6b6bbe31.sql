GRANT INSERT ON public.early_access_signups TO anon;
GRANT INSERT, SELECT ON public.early_access_signups TO authenticated;
GRANT ALL ON public.early_access_signups TO service_role;