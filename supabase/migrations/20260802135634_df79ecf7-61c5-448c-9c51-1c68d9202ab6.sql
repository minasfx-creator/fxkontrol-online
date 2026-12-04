
CREATE OR REPLACE FUNCTION public.owns_demo_session(p_session_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_session_id IS NOT NULL
     AND p_session_id ~ '^[0-9a-fA-F-]{36}$'
     AND EXISTS (
       SELECT 1 FROM public.demo_sessions
       WHERE id = p_session_id::uuid AND owner_id = auth.uid()
     );
$$;

DROP POLICY IF EXISTS "Users upload own demo evidence" ON storage.objects;
CREATE POLICY "Users upload own demo evidence"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'demo-evidence'
  AND (auth.uid())::text = (storage.foldername(name))[1]
  AND public.owns_demo_session((storage.foldername(name))[2])
);

DROP POLICY IF EXISTS "Users read own demo evidence" ON storage.objects;
CREATE POLICY "Users read own demo evidence"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'demo-evidence'
  AND (auth.uid())::text = (storage.foldername(name))[1]
  AND public.owns_demo_session((storage.foldername(name))[2])
);

DROP POLICY IF EXISTS "Marketplace packages: download by path only" ON storage.objects;
CREATE POLICY "Marketplace packages: published artifacts only"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'marketplace-packages'
  AND EXISTS (
    SELECT 1 FROM public.effect_package_versions v
    WHERE v.artifact_url LIKE '%' || storage.objects.name
  )
);

DROP POLICY IF EXISTS "Users can view own subscription" ON public.subscriptions;
CREATE POLICY "Users can view own subscription"
ON public.subscriptions FOR SELECT TO authenticated
USING (auth.uid() = user_id);
