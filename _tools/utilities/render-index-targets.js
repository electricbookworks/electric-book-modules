const cheerio = require('cheerio')
const { decode } = require('entities')
const { marked } = require('marked')
const { placeIndexTargets, standaloneStyle } = require('./place-index-targets')

// Match the browser's entity decoding without decoding HTML tags as text.
function parseMarkup (markup) {
  const $ = cheerio.load(marked.parseInline(markup), null, false)
  function decodeTextNodes (element) {
    $(element).contents().each((_, node) => {
      if (node.type === 'text') {
        node.data = decode(node.data)
      } else if (node.type === 'tag') {
        decodeTextNodes(node)
      }
    })
  }
  decodeTextNodes($.root())
  return $.root().html()
}

function renderIndexTargets ($, format) {
  const body = $('body')
  if (body.attr('data-index-targets') === 'loaded') {
    return false
  }
  const root = $('.content').get(0) || body.get(0) || $.root().get(0)
  const pdf = format === 'print-pdf' || format === 'screen-pdf'
  placeIndexTargets(root, {
    find: (node, selector) => $(node).find(selector).get(0),
    parseMarkup,
    insert (parent, before, attributes, standalone) {
      const target = $('<span>').attr(attributes).text('\u200b')
      target.attr('style', standalone
        ? standaloneStyle + (pdf ? '; break-after: avoid' : '')
        : 'position: absolute')
      if (before) {
        target.insertBefore(before)
      } else {
        $(parent).append(target)
      }
    }
  })
  body.attr('data-index-targets', 'loaded')
  return true
}

module.exports = renderIndexTargets
