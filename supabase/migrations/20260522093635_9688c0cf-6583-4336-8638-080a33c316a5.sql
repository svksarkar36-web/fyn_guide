
-- FAQs
CREATE TABLE public.module_faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  question text NOT NULL,
  answer text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_module_faqs_module ON public.module_faqs(module_id, order_index);
ALTER TABLE public.module_faqs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage faqs" ON public.module_faqs
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users view faqs in accessible modules" ON public.module_faqs
  FOR SELECT TO authenticated
  USING (user_has_module_access(auth.uid(), module_id));

CREATE TRIGGER trg_module_faqs_updated_at
  BEFORE UPDATE ON public.module_faqs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Documents
CREATE TABLE public.module_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  storage_path text NOT NULL,
  file_size bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_module_documents_module ON public.module_documents(module_id);
ALTER TABLE public.module_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage documents" ON public.module_documents
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users view documents in accessible modules" ON public.module_documents
  FOR SELECT TO authenticated
  USING (user_has_module_access(auth.uid(), module_id));

-- Storage bucket for PDFs
INSERT INTO storage.buckets (id, name, public) VALUES ('module-documents', 'module-documents', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins manage module-documents objects" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'module-documents' AND has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (bucket_id = 'module-documents' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users read module-documents for accessible modules" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'module-documents'
    AND EXISTS (
      SELECT 1 FROM public.module_documents d
      WHERE d.storage_path = storage.objects.name
        AND user_has_module_access(auth.uid(), d.module_id)
    )
  );
