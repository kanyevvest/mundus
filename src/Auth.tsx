import { FormEvent, useState } from 'react'
import { supabase, appUrl } from './supabase'

type Mode = 'login' | 'signup' | 'reset' | 'newpass'
const titles = { login: 'Войти', signup: 'Создать аккаунт', reset: 'Отправить письмо', newpass: 'Сохранить пароль' }

export default function Auth({ recovery, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'newpass' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const { error } =
      mode === 'login' ? await supabase.auth.signInWithPassword({ email, password })
      : mode === 'signup' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl } })
      : mode === 'reset' ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl })
      : await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setMessage(error.message)
    if (mode === 'signup' || mode === 'reset') setMessage('Проверьте почту и перейдите по ссылке из письма.')
    if (mode === 'newpass') onDone?.()
  }

  return (
    <main>
      <h1>Recall</h1>
      <form onSubmit={submit}>
        {mode !== 'newpass' && (
          <input type="email" required autoComplete="email" placeholder="Почта" value={email} onChange={e => setEmail(e.target.value)} />
        )}
        {mode !== 'reset' && (
          <input type="password" required minLength={8} placeholder="Пароль"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password} onChange={e => setPassword(e.target.value)} />
        )}
        <button disabled={busy}>{titles[mode]}</button>
      </form>
      {message && <p role="status">{message}</p>}
      {mode !== 'newpass' && (
        <nav>
          {(['login', 'signup', 'reset'] as const).filter(m => m !== mode).map(m => (
            <button key={m} className="link" onClick={() => { setMode(m); setMessage('') }}>
              {m === 'reset' ? 'Забыли пароль?' : titles[m]}
            </button>
          ))}
        </nav>
      )}
    </main>
  )
}
