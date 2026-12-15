import test from 'node:test'
import assert from 'node:assert/strict'
import { goto, resolve, setNavigator } from './navigation'
import { routePathFromPathname, tabFromPath } from './routes'

const base = '/Hui-hui/'

test('resolve prefixes route paths with the deployment base', () => {
  assert.equal(resolve('/profile', base), '/Hui-hui/profile')
  assert.equal(resolve('/', base), '/Hui-hui/')
  assert.equal(resolve('/Hui-hui/profile', base), '/Hui-hui/profile')
})

test('goto prefixes direct route paths before navigating', () => {
  let destination = ''
  setNavigator((path) => { destination = path })
  goto('/profile', base)
  assert.equal(destination, '/Hui-hui/profile')
})

test('route matching strips the deployment base before identifying tabs', () => {
  assert.equal(routePathFromPathname('/Hui-hui/profile', base), '/profile')
  assert.equal(tabFromPath('/Hui-hui/profile', base), 'profile')
  assert.equal(tabFromPath('/Hui-hui/', base), 'home')
  assert.equal(tabFromPath('/Hui-hui/unknown', base), null)
})
