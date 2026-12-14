import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as flatService from '../services/flatService'
import { useAuth } from './useAuth'

export const flatKeys = {
  mine: (userId) => ['flats', userId],
  members: (flatId) => ['members', flatId],
  balances: (flatId) => ['balances', flatId],
  invitations: (flatId) => ['invitations', flatId],
}

export function useMyFlats() {
  const { user } = useAuth()
  return useQuery({ queryKey: flatKeys.mine(user?.id), queryFn: () => flatService.listMyFlats(user.id), enabled: Boolean(user?.id) })
}

const activeOnly = (rows) => rows.filter((member) => member.status === 'active')

/** Current members of the flat. */
export const useMembers = (flatId) =>
  useQuery({ queryKey: flatKeys.members(flatId), queryFn: () => flatService.listMembers(flatId), enabled: Boolean(flatId), select: activeOnly })

/** Everyone who is or was in the flat, as { [userId]: member }; used to show names on historical expenses. */
export const usePeople = (flatId) =>
  useQuery({
    queryKey: flatKeys.members(flatId),
    queryFn: () => flatService.listMembers(flatId),
    enabled: Boolean(flatId),
    select: (rows) => Object.fromEntries(rows.map((member) => [member.userId, member])),
  })

export const useBalances = (flatId) =>
  useQuery({ queryKey: flatKeys.balances(flatId), queryFn: () => flatService.listBalances(flatId), enabled: Boolean(flatId) })

export const useInvitations = (flatId, enabled = true) =>
  useQuery({ queryKey: flatKeys.invitations(flatId), queryFn: () => flatService.listInvitations(flatId), enabled: Boolean(flatId) && enabled })

export const useInvitationPreview = (code, enabled) =>
  useQuery({
    queryKey: ['invitation-preview', code],
    queryFn: () => flatService.previewInvitation(code),
    enabled,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })

/** Builds a mutation that refreshes the listed query groups before reporting success. */
function useFlatMutation(mutationFn, invalidate) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn,
    onSuccess: async (result, variables) => {
      const keys = invalidate({ userId: user?.id, result, variables })
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    },
  })
}

export const useCreateFlat = () => useFlatMutation(flatService.createFlat, ({ userId }) => [flatKeys.mine(userId)])
export const useJoinFlat = () => useFlatMutation(flatService.joinFlat, ({ userId }) => [flatKeys.mine(userId)])
export const useLeaveFlat = () => useFlatMutation(flatService.leaveFlat, ({ userId }) => [flatKeys.mine(userId)])
export const useRenameFlat = () =>
  useFlatMutation(({ flatId, name }) => flatService.renameFlat(flatId, name), ({ userId }) => [flatKeys.mine(userId)])
export const useCreateInvitation = () =>
  useFlatMutation(({ flatId, ...options }) => flatService.createInvitation(flatId, options), ({ variables }) => [flatKeys.invitations(variables.flatId)])
export const useRevokeInvitation = () =>
  useFlatMutation(({ invitationId }) => flatService.revokeInvitation(invitationId), ({ variables }) => [flatKeys.invitations(variables.flatId)])
export const useRemoveMember = () =>
  useFlatMutation(({ flatId, userId }) => flatService.removeMember(flatId, userId), ({ variables }) => [flatKeys.members(variables.flatId), flatKeys.balances(variables.flatId)])
export const useSetMemberRole = () =>
  useFlatMutation(({ flatId, userId, role }) => flatService.setMemberRole(flatId, userId, role), ({ userId, variables }) => [flatKeys.members(variables.flatId), flatKeys.mine(userId)])
