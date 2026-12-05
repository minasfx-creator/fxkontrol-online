DROP POLICY IF EXISTS "Anyone authenticated can read entitlements" ON public.entitlements;
CREATE POLICY "Users read their own plan entitlements" ON public.entitlements
  FOR SELECT TO authenticated
  USING (plan_key = public.user_plan_key(auth.uid()) OR public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Authenticated can read packages" ON public.effect_packages;
CREATE POLICY "Admins read packages" ON public.effect_packages
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Authenticated can read package versions" ON public.effect_package_versions;
CREATE POLICY "Admins read package versions" ON public.effect_package_versions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Marketplace packages: published artifacts only" ON storage.objects;
CREATE POLICY "Marketplace packages: admins read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'marketplace-packages' AND public.has_role(auth.uid(), 'admin'::app_role));