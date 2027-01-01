import assert from 'node:assert/strict'
import { isSameOriginRequest, requestOrigin } from './request-origin.mjs'

const req = (url, headers = {}) => ({ url, headers: new Headers(headers) })
const DOCKER = 'https://0.0.0.0:3000/auth/callback?code=x'
const proxied = { host: 'my.gentanala.com', 'x-forwarded-proto': 'https' }

assert.equal(requestOrigin(req(DOCKER, proxied)), 'https://my.gentanala.com')
assert.equal(requestOrigin(req('http://0.0.0.0:3000/', proxied)), 'https://my.gentanala.com')
assert.equal(requestOrigin(req('http://localhost:3000/', { host: 'localhost:3000' })), 'http://localhost:3000')
assert.equal(requestOrigin(req('https://my.gentanala.com/x')), 'https://my.gentanala.com')
assert.equal(requestOrigin(req('https://my.gentanala.com/x', { host: 'bad host' })), 'https://my.gentanala.com')

assert.equal(isSameOriginRequest(req(DOCKER, { ...proxied, origin: 'https://my.gentanala.com' })), true)
assert.equal(isSameOriginRequest(req(DOCKER, { ...proxied, origin: 'https://evil.example' })), false)
assert.equal(isSameOriginRequest(req(DOCKER, { ...proxied, origin: 'null' })), false)
assert.equal(isSameOriginRequest(req(DOCKER, proxied)), true)
