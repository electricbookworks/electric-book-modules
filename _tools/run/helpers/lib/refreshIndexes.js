const fs = require('fs-extra')
const buildReferenceIndex = require('../reindex/build-reference-index.js')
const buildSearchIndex = require('../reindex/build-search-index.js')
const webpack = require('./webpack.js')
const jekyll = require('./jekyll.js')
const processContent = require('./processContent.js')
const epubHTMLTransformations = require('./epubHTMLTransformations.js')
const works = require('../paths/works.js')
const translations = require('../paths/translations.js')
const allFilesListed = require('./allFilesListed.js')
const projectSettings = require('./projectSettings.js')
const configsObject = require('./configsObject.js')

// Refresh indexes
async function refreshIndexes (argv) {
  try {
    /*
    Much of _tools doesn't properly cater for the baseurl.
    The assumption in most methods is that baseurl is ''.
    Setting baseurl here is a temporary/safe fix to avoid further regressions for now.
    */
    const _argv = {
      ...argv,
      baseurl: ''
    }
    if (!_argv.skipbuild) {
      await fs.emptyDir(process.cwd() + '/_site')
      await webpack(_argv)
      await jekyll(_argv)

      // Scrape the same DOM used to place the shipped anchors: before MathJax
      // and PDF transformations, but after EPUB transformations.
      if (argv.format === 'epub' || argv.format === 'print-pdf' || argv.format === 'screen-pdf') {
        for (const book of await works()) {
          for (const language of ['', ...await translations(book)]) {
            const bookArgs = { ..._argv, book, language }
            await processContent(bookArgs)
            if (argv.format === 'epub') {
              await epubHTMLTransformations(bookArgs)
            }
          }
        }
      }
    }

    const filesForIndexing = await allFilesListed(_argv, { check: true })
    if (projectSettings()['dynamic-indexing'] !== false) {
      await buildReferenceIndex(argv.format, filesForIndexing)
    }

    if (argv.format === 'web' ||
      argv.format === 'app') {
      buildSearchIndex(argv.format, filesForIndexing, configsObject())
    }
  } catch (error) {
    console.log(error)
  }
}

module.exports = refreshIndexes
