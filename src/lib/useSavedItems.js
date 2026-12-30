import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase.js'

/* Composite key so a hackathon and a job that happen to share an id never clash
   (the old localStorage Set keyed by bare id had this latent bug). */
export const savedKey = (type, id) => `${type}:${id}`

/**
 * User-scoped bookmarks backed by the `saved_items` table (replaces the old
 * localStorage Set). Returns:
 *   saved        Set of "type:id" keys
 *   toggleSaved  (type, id) => persist + optimistic update
 *   ready        true once the initial load finishes
 *   importLegacy (pairs) => one-time migration of old localStorage bookmarks
 */
export function useSavedItems(user, demo = false) {
  const [saved, setSaved] = useState(() => new Set())
  const [ready, setReady] = useState(demo)

  useEffect(() => {
    if (demo || !user) return
    let active = true
    async function load() {
      const { data, error } = await supabase
        .from('saved_items').select('item_type,item_id').eq('user_id', user.id)
      if (!active) return
      if (error) console.error('saved_items load error:', error)
      setSaved(new Set((data || []).map(r => savedKey(r.item_type, r.item_id))))
      setReady(true)
    }
    load()
    return () => { active = false }
  }, [user, demo])

  const toggleSaved = useCallback(async (type, id) => {
    if (!user && !demo) return
    const key = savedKey(type, id)
    const had = saved.has(key)

    // optimistic
    setSaved(prev => {
      const n = new Set(prev)
      if (had) n.delete(key); else n.add(key)
      return n
    })

    if (demo) return
    const q = had
      ? supabase.from('saved_items').delete().eq('user_id', user.id).eq('item_type', type).eq('item_id', String(id))
      : supabase.from('saved_items').insert({ user_id: user.id, item_type: type, item_id: String(id) })

    const { error } = await q
    if (error) {
      console.error('saved_items toggle error:', error)
      // revert on failure
      setSaved(prev => {
        const n = new Set(prev)
        if (had) n.add(key); else n.delete(key)
        return n
      })
    }
  }, [saved, user, demo])

  const importLegacy = useCallback(async (pairs) => {
    if (demo || !user || !pairs.length) return
    const rows = pairs.map(([type, id]) => ({ user_id: user.id, item_type: type, item_id: String(id) }))
    const { error } = await supabase.from('saved_items')
      .upsert(rows, { onConflict: 'user_id,item_type,item_id', ignoreDuplicates: true })
    if (error) { console.error('legacy bookmark import error:', error); return }
    setSaved(prev => {
      const n = new Set(prev)
      for (const [t, i] of pairs) n.add(savedKey(t, i))
      return n
    })
  }, [user, demo])

  return { saved, toggleSaved, ready, importLegacy }
}
