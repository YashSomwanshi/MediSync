import { supabase } from '@/integrations/supabase/client'

export interface CaregiverRelationship {
  id: string
  patient_id: string
  caregiver_id: string
  relationship_type: 'family' | 'friend' | 'professional' | 'other'
  can_view_medications: boolean
  can_receive_alerts: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export class CaregiverService {
  static async findUserByEmail(email: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, full_name, email, role')
      .eq('email', email)
      .single()

    if (error) {
      return null
    }

    return data
  }

  static async listCaregivers(patientId: string) {
    const { data, error } = await supabase
      .from('caregiver_relationships')
      .select(`
        *,
        profiles:caregiver_id (
          user_id,
          full_name,
          email
        )
      `)
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error listing caregivers:', error)
      return []
    }

    return data || []
  }

  static async addCaregiver(params: {
    patientId: string
    caregiverEmail: string
    relationshipType?: 'family' | 'friend' | 'professional' | 'other'
    canViewMedications?: boolean
    canReceiveAlerts?: boolean
  }) {
    const { patientId, caregiverEmail, relationshipType = 'family', canViewMedications = true, canReceiveAlerts = true } = params

    // First, check if the caregiver already exists
    const caregiver = await CaregiverService.findUserByEmail(caregiverEmail)
    
    if (caregiver) {
      // Caregiver exists, create the relationship
      const { data, error } = await supabase
        .from('caregiver_relationships')
        .insert({
          patient_id: patientId,
          caregiver_id: caregiver.user_id,
          relationship_type: relationshipType,
          can_view_medications: canViewMedications,
          can_receive_alerts: canReceiveAlerts,
          is_active: true,
        })
        .select()
        .single()

      if (error) {
        console.error('Error adding caregiver:', error)
        throw error
      }

      return { status: 'linked', data: data as CaregiverRelationship }
    } else {
      // Caregiver doesn't exist yet, create an invitation
      const { data, error } = await supabase
        .from('caregiver_invitations')
        .insert({
          patient_id: patientId,
          caregiver_email: caregiverEmail,
          relationship_type: relationshipType,
          can_view_medications: canViewMedications,
          can_receive_alerts: canReceiveAlerts,
          status: 'pending',
          invitation_token: crypto.randomUUID(),
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating caregiver invitation:', error)
        throw error
      }

      return { status: 'invited', data }
    }
  }

  static async updateCaregiverRelationship(id: string, updates: Partial<CaregiverRelationship>) {
    const { data, error } = await supabase
      .from('caregiver_relationships')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Error updating caregiver relationship:', error)
      throw error
    }

    return data as CaregiverRelationship
  }

  static async removeCaregiver(id: string) {
    const { error } = await supabase
      .from('caregiver_relationships')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Error removing caregiver:', error)
      throw error
    }

    return true
  }

  // New method to handle caregiver signup with pending invitations
  static async processPendingInvitations(caregiverUserId: string, caregiverEmail: string) {
    // Find pending invitations for this email
    const { data: invitations, error } = await supabase
      .from('caregiver_invitations')
      .select('*')
      .eq('caregiver_email', caregiverEmail)
      .eq('status', 'pending')

    if (error || !invitations || invitations.length === 0) {
      return []
    }

    // Create relationships for all pending invitations
    const relationships = []
    for (const invitation of invitations) {
      // Check if relationship already exists
      const { data: existingRel } = await supabase
        .from('caregiver_relationships')
        .select('*')
        .eq('patient_id', invitation.patient_id)
        .eq('caregiver_id', caregiverUserId)
        .single()

      if (existingRel) {
        // Relationship already exists, just mark invitation as accepted
      } else {
        // Create new relationship
        const { data: relationship, error: relError } = await supabase
          .from('caregiver_relationships')
          .insert({
            patient_id: invitation.patient_id,
            caregiver_id: caregiverUserId,
            relationship_type: invitation.relationship_type,
            can_view_medications: invitation.can_view_medications,
            can_receive_alerts: invitation.can_receive_alerts,
            is_active: true,
          })
          .select()
          .single()

        if (!relError) {
          relationships.push(relationship)
        } else {
          console.error('Error creating relationship:', relError)
        }
      }

      // Mark invitation as accepted
      await supabase
        .from('caregiver_invitations')
        .update({ status: 'accepted' })
        .eq('id', invitation.id)
    }

    return relationships
  }
}


