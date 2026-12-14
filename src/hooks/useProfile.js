import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as profileService from '../services/profileService'
import { useAuth } from './useAuth'

export const profileKey = (userId) => ['profile', userId]

/** The signed-in user's profile row. `data` is null if the row is missing. */
export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: profileKey(user?.id),
    queryFn: () => profileService.getProfile(user.id),
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
  })
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values) => profileService.updateProfile(user.id, values),
    onSuccess: (profile) => queryClient.setQueryData(profileKey(user.id), profile),
  })
}
