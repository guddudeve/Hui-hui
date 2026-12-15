/* @refresh reload */
import { render } from '@solidjs/web'
import App from './App'
// The original application stylesheet (Tailwind v4 + the full Delta design
// system: tokens, ambient/grain ground, desktop frame, widget styles).
import './styles/app.css'

const root = document.getElementById('root')
if (root === null) {
  throw new Error('Root element #root not found in index.html')
}

render(() => <App />, root)
