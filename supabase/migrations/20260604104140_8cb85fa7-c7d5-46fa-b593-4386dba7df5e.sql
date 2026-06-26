
CREATE TABLE public.video_language_sources (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  language text NOT NULL CHECK (language IN ('en','hi','kn','ta','te')),
  storage_path text NOT NULL,
  file_size bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (video_id, language)
);

GRANT SELECT ON public.video_language_sources TO authenticated;
GRANT ALL ON public.video_language_sources TO service_role;

ALTER TABLE public.video_language_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage video language sources"
  ON public.video_language_sources
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Learners read accessible video languages"
  ON public.video_language_sources
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = video_language_sources.video_id
      AND public.user_has_module_access(auth.uid(), v.module_id)
    )
  );

CREATE TRIGGER set_updated_at_video_language_sources
  BEFORE UPDATE ON public.video_language_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Backfill existing videos as English variants
INSERT INTO public.video_language_sources (video_id, language, storage_path)
SELECT id, 'en', storage_path FROM public.videos
ON CONFLICT (video_id, language) DO NOTHING;
