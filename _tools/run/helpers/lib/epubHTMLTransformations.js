const spawn = require('cross-spawn')
const logProcess = require('./logProcess.js')
const languagePathSegment = require('../paths/languagePathSegment.js')

// Run HTML transformations on elements in epubs
async function epubHTMLTransformations (argv) {
  console.log('Running epub HTML transformations ...')

  const args = ['runEpubTransformations', '--book', argv.book]
  if (languagePathSegment(argv)) {
    args.push('--language', argv.language)
  }
  if (!await logProcess(spawn('gulp', args), 'Run epub HTML transformations')) {
    throw new Error('EPUB HTML transformations failed for ' + argv.book)
  }
  return true
}

module.exports = epubHTMLTransformations
