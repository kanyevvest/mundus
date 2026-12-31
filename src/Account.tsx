import { FormEvent, useState } from 'react'
import { supabase } from './supabase'

export default function Account({ uid, name, onSaved }: { uid: string; name: string; onSaved: () => void }) {
  const [message, setMessage] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>, kind: 'name' | 'password') {
    e.preventDefault()
    const form = e.currentTarget
    const value = String(new FormData(form).get(kind)).trim()
    const { error } = kind === 'name'
      ? await supabase.from('profiles').update({ username: value }).eq('id', uid)
      : await supabase.auth.updateUser({ password: value })
    setMessage(error ? error.message : kind === 'name' ? 'Имя сохранено' : 'Пароль изменён')
    if (error) return
    if (kind === 'password') form.reset()
    else onSaved()
  }
  return (<>
    <form key={name} onSubmit={e => submit(e, 'name')}>
      <label>Имя<input name="name" maxLength={50} defaultValue={name} /></label>
      <button>Сохранить имя</button>
    </form>
    <form onSubmit={e => submit(e, 'password')}>
      <label>Новый пароль<input name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
      <button>Изменить пароль</button>
    </form>
    {message && <p role="status">{message}</p>}
  </>)
}
