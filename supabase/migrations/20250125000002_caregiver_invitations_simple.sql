-- Simple caregiver invitations table without complex triggers
CREATE TABLE IF NOT EXISTS public.caregiver_invitations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  caregiver_email TEXT NOT NULL,
  relationship_type TEXT NOT NULL DEFAULT 'family' CHECK (relationship_type IN ('family', 'friend', 'professional', 'other')),
  can_view_medications BOOLEAN NOT NULL DEFAULT true,
  can_receive_alerts BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  invitation_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.caregiver_invitations ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Patients can view their own invitations" ON public.caregiver_invitations;
DROP POLICY IF EXISTS "Patients can create invitations" ON public.caregiver_invitations;
DROP POLICY IF EXISTS "Patients can update their own invitations" ON public.caregiver_invitations;
DROP POLICY IF EXISTS "Patients can delete their own invitations" ON public.caregiver_invitations;

-- Create policies for caregiver invitations
CREATE POLICY "Patients can view their own invitations" 
ON public.caregiver_invitations 
FOR SELECT 
USING (auth.uid() = patient_id);

CREATE POLICY "Patients can create invitations" 
ON public.caregiver_invitations 
FOR INSERT 
WITH CHECK (auth.uid() = patient_id);

CREATE POLICY "Patients can update their own invitations" 
ON public.caregiver_invitations 
FOR UPDATE 
USING (auth.uid() = patient_id);

CREATE POLICY "Patients can delete their own invitations" 
ON public.caregiver_invitations 
FOR DELETE 
USING (auth.uid() = patient_id);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_caregiver_invitations_patient_id ON public.caregiver_invitations(patient_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_invitations_caregiver_email ON public.caregiver_invitations(caregiver_email);
CREATE INDEX IF NOT EXISTS idx_caregiver_invitations_status ON public.caregiver_invitations(status);

