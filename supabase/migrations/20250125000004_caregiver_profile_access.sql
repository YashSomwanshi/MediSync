-- Allow caregivers to view profiles of their patients
CREATE POLICY "Caregivers can view profiles of their patients" 
ON public.profiles 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships cr 
    WHERE cr.caregiver_id = auth.uid() 
    AND cr.patient_id = profiles.user_id 
    AND cr.is_active = true
  )
);

