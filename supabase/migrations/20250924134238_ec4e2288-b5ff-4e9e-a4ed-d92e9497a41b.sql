-- Create profiles table for additional user information
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'caregiver', 'admin')),
  date_of_birth DATE,
  emergency_contact TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create medications table
CREATE TABLE public.medications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'mg',
  instructions TEXT,
  prescriber TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create medication schedules table
CREATE TABLE public.medication_schedules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  medication_id UUID NOT NULL REFERENCES public.medications(id) ON DELETE CASCADE,
  time_of_day TIME NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekly', 'as_needed')),
  days_of_week INTEGER[] DEFAULT '{1,2,3,4,5,6,7}', -- 1=Monday, 7=Sunday
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create medication logs table (for tracking taken/missed doses)
CREATE TABLE public.medication_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  schedule_id UUID NOT NULL REFERENCES public.medication_schedules(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
  actual_time TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'taken', 'missed', 'skipped')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create caregiver relationships table
CREATE TABLE public.caregiver_relationships (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  caregiver_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL DEFAULT 'family' CHECK (relationship_type IN ('family', 'friend', 'professional', 'other')),
  can_view_medications BOOLEAN NOT NULL DEFAULT true,
  can_receive_alerts BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(patient_id, caregiver_id)
);

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_relationships ENABLE ROW LEVEL SECURITY;

-- Create policies for profiles
CREATE POLICY "Users can view their own profile" 
ON public.profiles 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile" 
ON public.profiles 
FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own profile" 
ON public.profiles 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Create policies for medications
CREATE POLICY "Patients can view their own medications" 
ON public.medications 
FOR SELECT 
USING (auth.uid() = patient_id);

CREATE POLICY "Patients can create their own medications" 
ON public.medications 
FOR INSERT 
WITH CHECK (auth.uid() = patient_id);

CREATE POLICY "Patients can update their own medications" 
ON public.medications 
FOR UPDATE 
USING (auth.uid() = patient_id);

CREATE POLICY "Patients can delete their own medications" 
ON public.medications 
FOR DELETE 
USING (auth.uid() = patient_id);

-- Create policies for medication schedules
CREATE POLICY "Patients can manage their medication schedules" 
ON public.medication_schedules 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.medications 
    WHERE medications.id = medication_schedules.medication_id 
    AND medications.patient_id = auth.uid()
  )
);

-- Create policies for medication logs
CREATE POLICY "Patients can manage their medication logs" 
ON public.medication_logs 
FOR ALL 
USING (auth.uid() = patient_id);

-- Create policies for caregiver relationships
CREATE POLICY "Users can view their caregiver relationships" 
ON public.caregiver_relationships 
FOR SELECT 
USING (auth.uid() = patient_id OR auth.uid() = caregiver_id);

CREATE POLICY "Patients can create caregiver relationships" 
ON public.caregiver_relationships 
FOR INSERT 
WITH CHECK (auth.uid() = patient_id);

CREATE POLICY "Patients can update their caregiver relationships" 
ON public.caregiver_relationships 
FOR UPDATE 
USING (auth.uid() = patient_id);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_medications_updated_at
  BEFORE UPDATE ON public.medications
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_medication_schedules_updated_at
  BEFORE UPDATE ON public.medication_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_medication_logs_updated_at
  BEFORE UPDATE ON public.medication_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_caregiver_relationships_updated_at
  BEFORE UPDATE ON public.caregiver_relationships
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for better performance
CREATE INDEX idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX idx_medications_patient_id ON public.medications(patient_id);
CREATE INDEX idx_medication_schedules_medication_id ON public.medication_schedules(medication_id);
CREATE INDEX idx_medication_logs_schedule_id ON public.medication_logs(schedule_id);
CREATE INDEX idx_medication_logs_patient_id ON public.medication_logs(patient_id);
CREATE INDEX idx_medication_logs_scheduled_time ON public.medication_logs(scheduled_time);
CREATE INDEX idx_caregiver_relationships_patient_id ON public.caregiver_relationships(patient_id);
CREATE INDEX idx_caregiver_relationships_caregiver_id ON public.caregiver_relationships(caregiver_id);

-- Function to find doses scheduled ~5 minutes from now (pre-reminder)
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
    AND ml.scheduled_time BETWEEN (NOW() + INTERVAL '5 minutes' - INTERVAL '1 minute')
                              AND (NOW() + INTERVAL '5 minutes' + INTERVAL '1 minute')
    AND ml.created_at > NOW() - INTERVAL '24 hours'
    AND NOT EXISTS (
      SELECT 1 FROM public.notification_logs nl 
      WHERE nl.medication_log_id = ml.id 
      AND nl.notification_type = 'reminder'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;