import test from 'node:test'
import assert from 'node:assert/strict'
import {getAttribution,getWaitlistContext} from '../src/lib/waitlist-context.js'

test('published Facebook URL selects the personal Living Book without changing attribution',()=>{
  const page=getWaitlistContext('?source=facebook&utm_campaign=livre-vivant-personnel')
  assert.equal(page.contextual,true)
  assert.match(page.content.title,/Livre de votre Vie/)
  assert.deepEqual(page.attribution,{source:'facebook',campaign:'livre-vivant-personnel'})
})
test('campaign independent of channel, known source fallback',()=>{
  assert.equal(getWaitlistContext('?utm_source=substack&utm_campaign=livre-vivant-personnel').content,getWaitlistContext('?source=memoires').content)
  assert.match(getWaitlistContext('?source=cogentia').content.title,/Jumeau Numérique/)
  assert.match(getWaitlistContext('?source=kys-services').content.title,/Cogentia Personal/)
})
test('unknown provenance is conserved but never becomes page copy or an inherited campaign',()=>{
  for(const search of ['','?source=other-book','?source=__proto__','?source=cogentia&utm_campaign=unknown','?utm_campaign=constructor']) assert.equal(getWaitlistContext(search).contextual,false)
  assert.deepEqual(getAttribution('?source=bad%20value&utm_source=facebook&utm_campaign=other'),{source:'facebook',campaign:'other'})
  assert.deepEqual(getAttribution('?source=other-book'),{source:'other-book',campaign:null})
})
