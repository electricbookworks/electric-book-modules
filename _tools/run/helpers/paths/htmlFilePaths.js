// Lint with JS Standard

// Import Node modules
const fsPath = require('path')
const fileList = require('./fileList.js')
const works = require('./works.js')
const translations = require('./translations.js')
const languagePathSegment = require('./languagePathSegment.js')

// Build out file paths from filename and work.
// languageSegment is a path segment such as '/es' for a translation,
// or an empty string for parent-language content at the book root.
function buildPaths (filenames, extension, work, languageSegment) {
  if (!extension) {
    extension = '.html'
  }

  // Provide fallback book
  if (!work) {
    work = 'book'
  }

  const pathToFiles = fsPath.normalize(process.cwd() + '/' +
              '_site/' +
              work +
              (languageSegment || ''))

  // Extract filenames from file objects,
  // and prepend path to each filename.
  const paths = filenames.map(function (filename) {
    if (typeof filename === 'object') {
      return fsPath.normalize(pathToFiles + '/' +
                    Object.keys(filename)[0] + extension)
    } else {
      return fsPath.normalize(pathToFiles + '/' +
                    filename + extension)
    }
  })
  return paths
}

// Get array of HTML-file paths for this output
// Options can be:
// allFiles: true | false (default is false)
async function htmlFilePaths (argv, extension, options) {
  'use strict'

  let paths = []

  if (options && options.allFiles === true) {
    const allWorks = await works()
    for (const work of allWorks) {
      // Add the files for this work
      const files = fileList(argv, work)
      const filePaths = buildPaths(files, extension, work)

      // Add its paths to the paths array
      paths.push(...filePaths)

      // Get the translations for this work
      for (const language of await translations(work)) {
        const languageFiles = fileList(argv, work, language)
        const languagePaths = buildPaths(languageFiles, extension, work, '/' + language)
        paths.push(...languagePaths)
      }
    }
  } else {
    const files = fileList(argv)
    paths = buildPaths(files, extension, argv.book, languagePathSegment(argv))
  }

  return paths
}

module.exports = htmlFilePaths
