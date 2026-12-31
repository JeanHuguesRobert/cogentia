// Presentation is a projection of provenance, not another registration system.
const clean = value => {
  const candidate = value?.trim()
  return candidate && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(candidate) ? candidate : null
}

export function getAttribution(search) {
  const params = new URLSearchParams(search)
  return {
    source: clean(params.get('source')) || clean(params.get('utm_source')) || 'direct',
    campaign: clean(params.get('utm_campaign')),
  }
}

const generic = Object.freeze({
  title: 'Être informé de l’ouverture du pilote',
  description: 'Laissez une adresse email pour demander une place dans la file et recevoir un message lorsque le pilote Cogentia Personal ouvrira.',
})
const livingBook = Object.freeze({
  title: 'Écrivez le Livre de votre Vie',
  subtitle: 'Construisez, ce faisant, votre Jumeau Numérique.',
  description: 'Rassemblez vos souvenirs, vos connaissances, vos expériences et vos projets. Avec votre IA, faites-en un Livre Vivant qui évoluera avec vous. Une future offre autonome de Cogentia.',
  example: { label: 'Découvrir Mémoires, un premier Livre Vivant personnel', url: 'https://memoires.baronsmariani.org/' },
})
const contexts = Object.freeze({
  'livre-vivant-personnel': livingBook,
  'cogentia': Object.freeze({ title: 'Votre Jumeau Numérique Personnel', description: 'Découvrez comment donner à votre IA une mémoire durable et la continuité nécessaire pour vous assister. Inscrivez-vous pour suivre l’ouverture du pilote Cogentia Personal.' }),
  'kys-services': Object.freeze({ title: 'Découvrez Cogentia Personal', description: 'Prolongez votre découverte de KYS Services avec votre propre Jumeau Numérique Personnel. Inscrivez-vous pour suivre l’ouverture du pilote.' }),
})
const sources = Object.freeze({ memoires: 'livre-vivant-personnel', cogentia: 'cogentia', 'kys-services': 'kys-services' })

// A known campaign wins over its distribution channel; the original two
// attribution fields remain intact. Unknown campaigns retain the generic page.
export function getWaitlistContext(search) {
  const attribution = getAttribution(search)
  const key = attribution.campaign || (Object.hasOwn(sources, attribution.source) ? sources[attribution.source] : null)
  const contextual = key !== null && Object.hasOwn(contexts, key)
  return { attribution, contextual, content: contextual ? contexts[key] : generic }
}
