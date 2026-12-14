const ebSlugify = require('./slugify')

const unsuitableHosts = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'math', 'meta', 'option', 'param', 'script', 'source', 'style', 'svg',
  'template', 'textarea', 'title', 'track', 'wbr'
])

// These elements cannot contain a span directly. Where possible, use a
// visible descendant rather than injecting invalid XHTML.
const restrictedParents = new Map([
  ['ul', 'li'], ['ol', 'li'], ['menu', 'li'], ['dl', 'dt, dd'],
  ['table', 'caption, td, th'], ['thead', 'td, th'], ['tbody', 'td, th'],
  ['tfoot', 'td, th'], ['tr', 'td, th'], ['colgroup', null],
  ['select', null], ['optgroup', null]
])

function tagName (node) {
  return node?.tagName?.toLowerCase()
}

function placement (comment, find) {
  const previous = comment.previousSibling
  const next = comment.nextSibling
  const parent = comment.parentNode
  const restricted = restrictedParents.has(tagName(parent))
  const ownLine = (!previous ||
    (previous.nodeType === 3 && /\n[ \t]*$/.test(previous.nodeValue))) &&
    (!next || (next.nodeType === 3 && /^[ \t]*\r?\n/.test(next.nodeValue)) || next.nodeType === 8)

  if (!ownLine && !restricted) {
    return { parent, before: next, standalone: false }
  }

  // Don't skip significant text: unrendered display math is a text node.
  let node = next
  while (node && (node.nodeType === 8 ||
    (node.nodeType === 3 && !/\S/.test(node.nodeValue)))) {
    node = node.nextSibling
  }

  const tag = tagName(node)
  if (node?.nodeType === 1 && !unsuitableHosts.has(tag)) {
    const selector = restrictedParents.get(tag)
    const host = restrictedParents.has(tag) ? selector && find(node, selector) : node
    if (host) {
      return { parent: host, before: host.firstChild, standalone: false }
    }
  }

  if (!restricted) {
    return { parent, before: next, standalone: true }
  }
}

// Both browser and Cheerio nodes expose the same sibling and child properties.
// Collect placements before modifying the tree so consecutive comments agree.
function placeIndexTargets (root, { find, parseMarkup, insert }) {
  const placements = []
  function collect (parent) {
    for (let node = parent.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 8 && /^\s*index:/.test(node.nodeValue)) {
        const target = placement(node, find)
        if (target) {
          placements.push({ ...target, text: node.nodeValue })
        }
      } else if (node.nodeType === 1 && tagName(node) !== 'template') {
        collect(node)
      }
    }
  }
  collect(root)

  const counts = new Map()
  let total = 0
  placements.forEach(({ parent, before, standalone, text }) => {
    text.split('\n').forEach(rawLine => {
      let markup = rawLine.replace(/^\s*index:/, '').trim()
      if (!markup) {
        return
      }

      const entry = markup.split('\\').pop().trim().replace(/^~+|~+$/, '')
      let range = 'specific'
      if (markup.startsWith('~')) {
        range = 'to'
        markup = markup.slice(1)
      } else if (markup.endsWith('~')) {
        range = 'from'
        markup = markup.slice(0, -1)
      }

      const slug = ebSlugify(parseMarkup(markup), true)
      const count = (counts.get(slug) || 0) + 1
      counts.set(slug, count)
      const classes = 'index-target index-target-' + range
      insert(parent, before, {
        id: slug + '--iid-' + count,
        class: standalone ? classes + ' index-target-standalone' : classes,
        'data-index-markup': markup,
        'data-index-entry': entry
      }, standalone)
      total += 1
    })
  })
  return total
}

module.exports = {
  placeIndexTargets,
  standaloneStyle: 'display: block; height: 0; line-height: 0; overflow: hidden'
}
