
-- Tighten anonymous upload policies for beta-feedback and demo-evidence buckets.

-- beta-feedback: require a second path segment (submission id) at least 8 chars, preventing collisions and open overwrites.
DROP POLICY IF EXISTS "Anyone can upload beta feedback attachments" ON storage.objects;
CREATE POLICY "Beta feedback uploads require submission id folder"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'assets'
  AND (storage.foldername(name))[1] = 'beta-feedback'
  AND (storage.foldername(name))[2] IS NOT NULL
  AND length((storage.foldername(name))[2]) >= 8
);

-- demo-evidence: require authenticated user and their uid as the first folder segment.
DROP POLICY IF EXISTS "Anyone can upload demo evidence" ON storage.objects;
CREATE POLICY "Users upload own demo evidence"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'demo-evidence'
  AND (auth.uid())::text = (storage.foldername(name))[1]
);
