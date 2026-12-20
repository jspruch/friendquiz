import type { User } from '@supabase/supabase-js'
import { queryOptions } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type Profile = { id: string; display_name: string }

const columns = 'id, display_name'

export function profileQuery(userId: string) {
  return queryOptions({
    queryKey: ['profile', userId],
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(columns)
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      return data
    },
    staleTime: Infinity,
  })
}

export async function saveProfile(
  userId: string,
  displayName: string,
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: userId, display_name: displayName })
    .select(columns)
    .single()
  if (error) throw error
  return data
}

function metadataName(user: User): string {
  const metadata = user.user_metadata ?? {}
  for (const name of [metadata.full_name, metadata.name]) {
    if (typeof name === 'string' && name.trim()) return name.trim()
  }
  return ''
}

export function googleName(user: User): string {
  return metadataName(user) || user.email || ''
}

export function suggestedDisplayName(user: User): string {
  return metadataName(user).split(/\s+/)[0] ?? ''
}
