-- Add policy for caregivers to create relationships when processing invitations
CREATE POLICY "Caregivers can create relationships from invitations" 
ON public.caregiver_relationships 
FOR INSERT 
WITH CHECK (
  auth.uid() = caregiver_id AND 
  EXISTS (
    SELECT 1 FROM public.caregiver_invitations ci 
    WHERE ci.caregiver_email = (SELECT email FROM public.profiles WHERE user_id = auth.uid())
    AND ci.patient_id = caregiver_relationships.patient_id
    AND ci.status = 'pending'
  )
);

