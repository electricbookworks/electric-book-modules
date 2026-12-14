const spawn = require('cross-spawn')
const logProcess = require('./logProcess.js')
const projectSettings = require('./projectSettings.js')
const languagePathSegment = require('../paths/languagePathSegment.js')

// Processes index-list items as linked references in output HTML
async function renderIndexLinks (argv) {
  if (projectSettings()['dynamic-indexing'] !== false) {
    console.log('Adding links to reference indexes ...')

    const args = ['renderIndexListReferences', '--book', argv.book, '--format', argv.format]
    if (languagePathSegment(argv)) {
      args.push('--language', argv.language)
    }
    if (argv.configs) {
      args.push('--configs', argv.configs)
    }
    if (!await logProcess(spawn('gulp', args), 'Index links')) {
      throw new Error('Could not render index links for ' + argv.book)
    }
    return true
  }
}

module.exports = renderIndexLinks
