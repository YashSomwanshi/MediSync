import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { CaregiverService } from '@/services/caregiverService'

export default function AuthCallbackHandler() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const code = params.get('code')
    const type = params.get('type') // e.g., signup, recovery, magiclink

    if (code) {
      ;(async () => {
        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession({ code })
          if (!error && data.user) {
            // Check if profile exists, create if not
            const { data: existingProfile } = await supabase
              .from('profiles')
              .select('id')
              .eq('user_id', data.user.id)
              .single()

            if (!existingProfile) {
              // Create profile with user metadata
              await supabase
                .from('profiles')
                .insert({
                  user_id: data.user.id,
                  full_name: data.user.user_metadata?.full_name || 'User',
                  email: data.user.email || '',
                  phone: data.user.user_metadata?.phone || null,
                  role: data.user.user_metadata?.role || 'patient',
                  date_of_birth: data.user.user_metadata?.date_of_birth || null,
                  emergency_contact: data.user.user_metadata?.emergency_contact || null,
                })
            }

            // Process pending caregiver invitations if this is a caregiver
            if (data.user.user_metadata?.role === 'caregiver' || data.user.email) {
              try {
                console.log('Processing pending invitations for caregiver:', data.user.email)
                const result = await CaregiverService.processPendingInvitations(data.user.id, data.user.email || '')
                console.log('Processed invitations result:', result)
                if (result.length > 0) {
                  console.log('Successfully linked caregiver to', result.length, 'patients')
                }
              } catch (error) {
                console.error('Error processing pending invitations:', error)
              }
            }

            // Remove query params from URL
            const cleanUrl = location.pathname
            window.history.replaceState({}, '', cleanUrl)
            navigate('/dashboard')
          }
        } catch {
          // ignore; user can try manual sign-in
        }
      })()
    }
  }, [location, navigate])

  return null
}