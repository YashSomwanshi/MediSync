-- Allow caregivers to view medications of their patients
-- This fixes the issue where caregivers can't see patient medications

-- Policy to allow caregivers to view medications of their patients
CREATE POLICY "Caregivers can view medications of their patients" ON public.medications
FOR SELECT
TO authenticated
USING (
  -- Allow caregivers to view medications of patients they're linked to
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships 
    WHERE caregiver_id = auth.uid() 
    AND patient_id = medications.patient_id
    AND can_view_medications = true
  )
  OR
  -- Allow patients to view their own medications
  auth.uid() = patient_id
);

-- Policy to allow caregivers to view medication schedules of their patients
CREATE POLICY "Caregivers can view medication schedules of their patients" ON public.medication_schedules
FOR SELECT
TO authenticated
USING (
  -- Allow caregivers to view schedules for medications of patients they're linked to
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships cr
    JOIN public.medications m ON m.patient_id = cr.patient_id
    WHERE cr.caregiver_id = auth.uid() 
    AND m.id = medication_schedules.medication_id
    AND cr.can_view_medications = true
  )
  OR
  -- Allow patients to view their own medication schedules
  EXISTS (
    SELECT 1 FROM public.medications m
    WHERE m.id = medication_schedules.medication_id
    AND m.patient_id = auth.uid()
  )
);

-- Policy to allow caregivers to view medication logs of their patients
CREATE POLICY "Caregivers can view medication logs of their patients" ON public.medication_logs
FOR SELECT
TO authenticated
USING (
  -- Allow caregivers to view logs of patients they're linked to
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships 
    WHERE caregiver_id = auth.uid() 
    AND patient_id = medication_logs.patient_id
    AND can_view_medications = true
  )
  OR
  -- Allow patients to view their own medication logs
  auth.uid() = patient_id
);

