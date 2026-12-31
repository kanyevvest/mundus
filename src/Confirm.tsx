import { useRef } from 'react'
export default function Confirm({ label, text, onYes }: { label: string; text: string; onYes: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (<>
    <button className="link" onClick={() => ref.current?.showModal()}>{label}</button>
    <dialog ref={ref}>
      <p>{text}</p>
      <button className="danger" onClick={() => { ref.current?.close(); onYes() }}>Удалить</button>
      <button className="link" onClick={() => ref.current?.close()}>Отмена</button>
    </dialog>
  </>)
}
