import type { JSX } from '@solidjs/web'
import { Errored } from 'solid-js'
import { createRouter, defineRoutes } from '@solidjs/router'
import Layout from '@/app/Layout'
import Home from '@/pages/home'
import Learning from '@/pages/learning'
import Tests from '@/pages/tests'
import Notes from '@/pages/notes'
import Profile from '@/pages/profile'
import Syllabus from '@/pages/syllabus'
import Doubts from '@/pages/doubts'
import Playground from '@/pages/playground'

/**
 * Composition root — route table for all pages. Tab ↔ route mapping lives in
 * src/lib/routes.ts.
 */
const routes = defineRoutes([
  { path: '/', component: Home },
  { path: '/learning', component: Learning },
  // Legacy URL — the Library and Learning pages are merged into /learning.
  { path: '/library', component: Learning },
  { path: '/tests', component: Tests },
  { path: '/notes', component: Learning },
  { path: '/focus', component: Home },
  { path: '/analytics', component: Home },
  { path: '/profile', component: Profile },
  { path: '/syllabus', component: Syllabus },
  { path: '/doubts', component: Learning },
  { path: '/playground', component: Playground },
])

/** Router 2.0: the instance is the provider; the layout is a render prop. */
const Router = createRouter({ routes, base: import.meta.env.BASE_URL })

export default function App(): JSX.Element {
  return (
    <Errored
      fallback={(error, reset): JSX.Element => (
        <div class="min-h-screen grid place-items-center p-8 bg-background text-foreground">
          <div class="max-w-xl glass rounded-2xl elev-2 p-6">
            <p class="text-sm font-semibold mb-2">A render error was isolated</p>
            <pre class="text-xs whitespace-pre-wrap text-muted-foreground">{String(error())}</pre>
            <button class="mt-4 rounded-full px-4 py-2 text-xs glass-strong" onClick={() => reset()}>
              Try again
            </button>
          </div>
        </div>
      )}
    >
      <Router>
        {(routerProps): JSX.Element => <Layout>{routerProps.children}</Layout>}
      </Router>
    </Errored>
  )
}
