-- Allow caregivers to view their own profile data when joined
-- This fixes the issue where profiles:caregiver_id returns null

-- Policy to allow caregivers to view their own profile when joined in relationships
CREATE POLICY "Caregivers can view their own profile in relationships" ON public.profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
);

-- Also ensure the existing policy allows viewing profiles in relationships
-- Update the existing policy to be more permissive for relationship queries
DROP POLICY IF EXISTS "Caregivers can view profiles of their patients" ON public.profiles;

CREATE POLICY "Caregivers can view profiles of their patients" ON public.profiles
FOR SELECT
TO authenticated
USING (
  -- Allow caregivers to view patient profiles they're linked to
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships 
    WHERE caregiver_id = auth.uid() 
    AND patient_id = profiles.user_id
  )
  OR
  -- Allow caregivers to view their own profile
  auth.uid() = user_id
  OR
  -- Allow patients to view their caregiver profiles
  EXISTS (
    SELECT 1 FROM public.caregiver_relationships 
    WHERE patient_id = auth.uid() 
    AND caregiver_id = profiles.user_id
  )
);

