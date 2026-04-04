-- Track last activity on dialogue sessions when messages are appended
ALTER TABLE public.chat_sessions
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

UPDATE public.chat_sessions
SET updated_at = created_at
WHERE updated_at IS NULL;

ALTER TABLE public.chat_sessions
  ALTER COLUMN updated_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT now();

CREATE INDEX IF NOT EXISTS chat_sessions_user_id_updated_at_idx
  ON public.chat_sessions (user_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.touch_chat_session_from_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.chat_sessions
  SET updated_at = now()
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS chat_messages_touch_session ON public.chat_messages;

CREATE TRIGGER chat_messages_touch_session
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW
  EXECUTE PROCEDURE public.touch_chat_session_from_message();

-- Ad-hoc analytics / SQL editor (respects RLS on underlying tables)
DROP VIEW IF EXISTS public.chat_session_summary;

CREATE VIEW public.chat_session_summary
WITH (security_invoker = true)
AS
SELECT
  s.id AS session_id,
  s.user_id,
  s.scenario,
  s.goal,
  s.qual_run_id,
  s.created_at,
  s.updated_at,
  count(m.id) AS message_count,
  min(m.created_at) AS first_message_at,
  max(m.created_at) AS last_message_at
FROM public.chat_sessions s
LEFT JOIN public.chat_messages m ON m.session_id = s.id
GROUP BY
  s.id,
  s.user_id,
  s.scenario,
  s.goal,
  s.qual_run_id,
  s.created_at,
  s.updated_at;

GRANT SELECT ON public.chat_session_summary TO authenticated;
