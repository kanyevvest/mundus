import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
declare const __BUILD__: string
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js?v=${__BUILD__}`)
createRoot(document.getElementById('root')!).render(<App />)
