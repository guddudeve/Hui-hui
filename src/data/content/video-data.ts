// Plain data accessor split out of the legacy video-player.tsx (Task 40-b).
//
// The old module mixed the <VideoLayer/> component with a `getVideo(id)`
// helper that other modules imported; the Svelte port keeps the same split:
// the component lives in video-layer.svelte, this pure lookup lives here.
//
// Reads the VANILLA store (appStore.getState()) on purpose — it is meant for
// non-reactive contexts (event handlers, intervals). Inside templates or
// $derived blocks, read `app.videos` (store.svelte) so the access is tracked.
import { appStore } from '@/state/store'
import type { Video } from '@/data/content/content-types'

export function getVideo(id: string): Video | undefined {
  return appStore.getState().videos.find((v) => v.id === id)
}
