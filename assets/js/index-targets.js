import { placeIndexTargets, standaloneStyle } from '../../_tools/utilities/place-index-targets'
import { ebDecodeHtmlEntitiesPreservingTags } from './utilities'
import marked from './marked'

export default function ebIndexTargetsInit () {
  // PDF and EPUB targets are pre-rendered.
  if (document.querySelector('[data-index-targets]') ||
      process.env.output === 'screen-pdf' || process.env.output === 'print-pdf' || !marked) {
    return
  }

  const count = placeIndexTargets(document.querySelector('.content') || document.body, {
    find: (node, selector) => node.querySelector(selector),
    parseMarkup: markup => ebDecodeHtmlEntitiesPreservingTags(marked.parseInline(markup)),
    insert (parent, before, attributes, standalone) {
      const target = document.createElement('span')
      Object.entries(attributes).forEach(([name, value]) => target.setAttribute(name, value))
      if (standalone) {
        target.setAttribute('style', standaloneStyle)
      }
      parent.insertBefore(target, before)
    }
  })

  document.body.setAttribute('data-index-targets', count ? 'loaded' : 'none')
  const hash = window.location.hash
  if (hash) {
    const target = document.getElementById(hash.slice(1))
    if (target?.classList.contains('index-target')) {
      target.scrollIntoView()
    }
  }
}
