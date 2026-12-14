const works = require('../paths/works.js')
const translations = require('../paths/translations.js')
const languagePathSegment = require('../paths/languagePathSegment.js')
const projectSettings = require('./projectSettings.js')
const processComments = require('./processComments.js')

// Manage the rendering of index comments for one or all works
async function renderIndexComments (argv, options) {
  if (projectSettings()['dynamic-indexing'] !== false) {
    console.log('Processing indexing comments ...')

    if (options && options.allFiles === true) {
      for (const work of await works()) {
        await processComments(work, undefined, argv)
        for (const language of await translations(work)) {
          await processComments(work, language, argv)
        }
      }
    } else {
      const language = languagePathSegment(argv) ? argv.language : undefined
      await processComments(argv.book, language, argv)
    }
  }
  return true
}

module.exports = renderIndexComments
