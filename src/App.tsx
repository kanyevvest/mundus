import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Auth from './Auth'

export default function App() {
  const [session, setSession] = useState<Session | null>()
  const [recovery, setRecovery] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function removeAccount() {
    const { error } = await supabase.rpc('delete_account')
    if (error) return setError(error.message)
    await supabase.auth.signOut({ scope: 'local' })
    setConfirming(false)
  }

  if (session === undefined) return <main>Загрузка…</main>
  if (recovery) return <Auth recovery onDone={() => setRecovery(false)} />
  if (!session) return <Auth />

  return (
    <main>
      <h1>Recall</h1>
      <p>{session.user.email}</p>
      <button onClick={() => supabase.auth.signOut()}>Выйти</button>
      {confirming ? (
        <div role="alertdialog">
          <p>Аккаунт, колоды, карточки и история удалятся навсегда.</p>
          <button className="danger" onClick={removeAccount}>Удалить навсегда</button>
          <button className="link" onClick={() => setConfirming(false)}>Отмена</button>
        </div>
      ) : (
        <button className="link" onClick={() => setConfirming(true)}>Удалить аккаунт</button>
      )}
      {error && <p role="status">{error}</p>}
    </main>
  )
}
