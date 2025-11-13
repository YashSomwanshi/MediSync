-- Fix the check_missed_doses function to resolve the FILTER error
DROP FUNCTION IF EXISTS public.check_missed_doses();

CREATE OR REPLACE FUNCTION public.check_missed_doses()
RETURNS TABLE(
  medication_log_id UUID,
  patient_id UUID,
  medication_name TEXT,
  dosage TEXT,
  unit TEXT,
  scheduled_time TIMESTAMP WITH TIME ZONE,
  patient_name TEXT,
  patient_email TEXT,
  caregivers JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ml.id as medication_log_id,
    ml.patient_id,
    m.name as medication_name,
    m.dosage,
    m.unit,
    ml.scheduled_time,
    p.full_name as patient_name,
    p.email as patient_email,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'caregiver_id', cr.caregiver_id,
            'caregiver_name', cg.full_name,
            'caregiver_email', cg.email
          )
        )
        FROM public.caregiver_relationships cr
        JOIN public.profiles cg ON cr.caregiver_id = cg.user_id
        WHERE cr.patient_id = ml.patient_id 
          AND cr.is_active = true 
          AND cr.can_receive_alerts = true
      ),
      '[]'::jsonb
    ) as caregivers
  FROM public.medication_logs ml
  JOIN public.medication_schedules ms ON ml.schedule_id = ms.id
  JOIN public.medications m ON ms.medication_id = m.id
  JOIN public.profiles p ON ml.patient_id = p.user_id
  WHERE ml.status = 'pending'
    AND ml.scheduled_time < NOW() - INTERVAL '30 minutes' -- 30 minutes after scheduled time
    AND ml.created_at > NOW() - INTERVAL '24 hours' -- Only check logs from last 24 hours
    AND NOT EXISTS (
      SELECT 1 FROM public.notification_logs nl 
      WHERE nl.medication_log_id = ml.id 
      AND nl.notification_type = 'missed_dose'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Also create the find_upcoming_doses_for_pre_reminder function if it doesn't exist
CREATE OR REPLACE FUNCTION public.find_upcoming_doses_for_pre_reminder()
RETURNS TABLE(
  medication_log_id UUID,
  patient_id UUID,
  medication_name TEXT,
  dosage TEXT,
  unit TEXT,
  scheduled_time TIMESTAMP WITH TIME ZONE,
  patient_name TEXT,
  patient_email TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ml.id as medication_log_id,
    ml.patient_id,
    m.name as medication_name,
    m.dosage,
    m.unit,
    ml.scheduled_time,
    p.full_name as patient_name,
    p.email as patient_email
  FROM public.medication_logs ml
  JOIN public.medication_schedules ms ON ml.schedule_id = ms.id
  JOIN public.medications m ON ms.medication_id = m.id
  JOIN public.profiles p ON ml.patient_id = p.user_id
  WHERE ml.status = 'pending'
    AND ml.scheduled_time BETWEEN NOW() AND NOW() + INTERVAL '5 minutes' -- Within next 5 minutes
    AND NOT EXISTS (
      SELECT 1 FROM public.notification_logs nl 
      WHERE nl.medication_log_id = ml.id 
      AND nl.notification_type = 'reminder'
      AND nl.created_at > NOW() - INTERVAL '10 minutes' -- Don't send duplicate reminders
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
