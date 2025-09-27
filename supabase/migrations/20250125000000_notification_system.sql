-- Create notification preferences table
CREATE TABLE public.notification_preferences (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  email_notifications BOOLEAN NOT NULL DEFAULT true,
  missed_dose_alerts BOOLEAN NOT NULL DEFAULT true,
  reminder_frequency INTEGER NOT NULL DEFAULT 30, -- minutes after scheduled time
  quiet_hours_start TIME DEFAULT '22:00',
  quiet_hours_end TIME DEFAULT '08:00',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- Create notification logs table
CREATE TABLE public.notification_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  caregiver_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  medication_log_id UUID NOT NULL REFERENCES public.medication_logs(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('missed_dose', 'reminder', 'escalation')),
  email_sent BOOLEAN NOT NULL DEFAULT false,
  sent_at TIMESTAMP WITH TIME ZONE,
  email_subject TEXT,
  email_content TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- Create policies for notification preferences
CREATE POLICY "Users can manage their own notification preferences" 
ON public.notification_preferences 
FOR ALL 
USING (auth.uid() = user_id);

-- Create policies for notification logs
CREATE POLICY "Users can view notification logs for their medications" 
ON public.notification_logs 
FOR SELECT 
USING (
  auth.uid() = patient_id OR 
  auth.uid() = caregiver_id OR
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships cr 
    WHERE cr.patient_id = notification_logs.patient_id 
    AND cr.caregiver_id = auth.uid() 
    AND cr.can_receive_alerts = true
  )
);

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_notification_logs_updated_at
  BEFORE UPDATE ON public.notification_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_notification_preferences_user_id ON public.notification_preferences(user_id);
CREATE INDEX idx_notification_logs_patient_id ON public.notification_logs(patient_id);
CREATE INDEX idx_notification_logs_caregiver_id ON public.notification_logs(caregiver_id);
CREATE INDEX idx_notification_logs_medication_log_id ON public.notification_logs(medication_log_id);
CREATE INDEX idx_notification_logs_created_at ON public.notification_logs(created_at);

-- Function to create default notification preferences for new users
CREATE OR REPLACE FUNCTION public.create_default_notification_preferences()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.user_id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create default notification preferences when a profile is created
CREATE TRIGGER create_default_notification_preferences_trigger
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.create_default_notification_preferences();

-- Function to check for missed doses and create notification logs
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
      jsonb_agg(
        jsonb_build_object(
          'caregiver_id', cr.caregiver_id,
          'caregiver_name', cg.full_name,
          'caregiver_email', cg.email
        ) FILTER (WHERE cr.caregiver_id IS NOT NULL AND cr.can_receive_alerts = true),
        '[]'::jsonb
      ),
      '[]'::jsonb
    ) as caregivers
  FROM public.medication_logs ml
  JOIN public.medication_schedules ms ON ml.schedule_id = ms.id
  JOIN public.medications m ON ms.medication_id = m.id
  JOIN public.profiles p ON ml.patient_id = p.user_id
  LEFT JOIN public.caregiver_relationships cr ON cr.patient_id = ml.patient_id AND cr.is_active = true
  LEFT JOIN public.profiles cg ON cr.caregiver_id = cg.user_id
  WHERE ml.status = 'pending'
    AND ml.scheduled_time < NOW() - INTERVAL '30 minutes' -- 30 minutes after scheduled time
    AND ml.created_at > NOW() - INTERVAL '24 hours' -- Only check logs from last 24 hours
    AND NOT EXISTS (
      SELECT 1 FROM public.notification_logs nl 
      WHERE nl.medication_log_id = ml.id 
      AND nl.notification_type = 'missed_dose'
    )
  GROUP BY ml.id, ml.patient_id, m.name, m.dosage, m.unit, ml.scheduled_time, p.full_name, p.email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to mark medication as missed after notification
CREATE OR REPLACE FUNCTION public.mark_medication_missed(med_log_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  UPDATE public.medication_logs 
  SET status = 'missed', updated_at = NOW()
  WHERE id = med_log_id AND status = 'pending';
  
  RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
