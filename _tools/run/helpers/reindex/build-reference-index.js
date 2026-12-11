const cheerio = require('cheerio')
const fs = require('fs')
const fsPath = require('path')
const fsPromises = require('fs/promises')
const renderIndexTargets = require('../../../utilities/render-index-targets')
const cleanIndexFiles = require('./clean-index-files.js')
const toStandardJsLiteral = require('./js-literal.js')

// Work out the reference-index filename for a book/language group.
// Book index targets are split per book and per language, so the
// generated files are smaller and more performant. Targets that don't
// belong to a book fall back to the global filename.
function referenceIndexFileName (book, language, outputFormat) {
  if (!book) {
    return 'book-index-' + outputFormat + '.js'
  }

  // Omit the language segment for the default language.
  const languageSegment = language ? '-' + language : ''
  return outputFormat + '-' + book + languageSegment + '-index.js'
}

// The main process for generating an index of targets.
async function buildReferenceIndex (outputFormat, filesData) {
  // Group the book-index targets by book and language. Each group is
  // a 'database' of the targets for one book/language combination.
  // Files that don't belong to a book fall back to a global group.
  const groups = new Map()

  function getGroup (book, language) {
    const key = book ? book + '|' + (language || '') : '__global__'
    if (!groups.has(key)) {
      groups.set(key, {
        book: book || '',
        language: language || '',
        pages: []
      })
    }
    return groups.get(key)
  }

  let i
  for (i = 0; i < filesData.length; i += 1) {
    const path = fsPath.normalize(process.cwd() + '/_site/' + filesData[i].path)

    // Get the filename.
    // Note we don't use the full normalized path, because
    // on Windows that would need to split on \ not /.
    const filename = filesData[i].path.split('/').pop()

    // Check that the page exists before we
    // try to open it
    if (!fs.existsSync(fsPath.normalize(path))) {
      console.log(fsPath.normalize(path) + ' is listed for the reference index, but can\'t be found.')
      continue
    }

    // User feedback.
    // We can normalise the path here for readability.
    console.log('Indexing ' + fsPath.normalize(path) + ' for reference index.')

    // Read and parse the page's HTML.
    // Use XML mode for epub, matching the gulp index pre-processing.
    const html = await fsPromises.readFile(fsPath.normalize(path), 'utf8')
    const $ = cheerio.load(html, { xmlMode: outputFormat === 'epub' })

    renderIndexTargets($, outputFormat)

    // Check if the page has any index targets.
    if ($('.index-target').length === 0) {
      console.log('No index targets found for ' + filename + ', skipping.')
      continue
    }

    // Collect the index targets on this page.
    // Note that we do not sort the entries. The items are added in
    // order of appearance in the DOM, even if their ID numbers don't
    // run in order. Their array order should match the order they're
    // used for page references at each entry in the book index.
    const indexEntries = []
    $('.index-target').each(function (i, element) {
      const entry = $(element)

      // Check if this target starts or ends a reference range
      let range = ''
      if (entry.hasClass('index-target-from')) {
        range = 'from'
      }
      if (entry.hasClass('index-target-to')) {
        range = 'to'
      }

      // Get the entry's nesting as an array.
      // It might be a nested entry, where each level
      // of nesting appears after double back slashes \\.
      // e.g. software \\ book-production
      const rawEntriesByLevel = entry.attr('data-index-markup').split('\\')

      // Trim whitespace from each entry
      // https://stackoverflow.com/a/41183617/1781075
      const entriesByLevel = rawEntriesByLevel.map(str => str.trim())

      // We want this for each entry on each page:
      // {
      //   entrySlug: 'entry-text'
      //   entryText: 'Entry Text',
      //   filename: 'filename.html',
      //   id: '#entry-text--iid-1',
      //   path: samples/filename.html
      // }
      const id = entry.attr('id')

      indexEntries.push({
        entrySlug: id.split('--iid-')[0],
        entryText: entry.attr('data-index-entry'),
        entryTree: JSON.stringify(entriesByLevel),
        id,
        range,
        filename
      })
    })

    // Add the entries to the group for this file's book and language,
    // if there are any.
    if (indexEntries.length > 0) {
      getGroup(filesData[i].book, filesData[i].language).pages.push(indexEntries)
    }
  }

  // Ensure the _indexes directory exists.
  const indexesDir = fsPath.normalize(process.cwd() + '/_indexes')
  if (!fs.existsSync(indexesDir)) {
    fs.mkdirSync(indexesDir, { recursive: true })
  }

  // Write a book index 'database' file for each book/language group.
  // We add module.exports so that we can use indexTargets
  // in Node processes (i.e. gulp with cheerio)
  // and in other JS modules.
  // The data is written as a Standard-style JS literal so the files
  // are human-readable and pass linting; webpack minifies them later.
  for (const group of groups.values()) {
    const fileName = referenceIndexFileName(group.book, group.language, outputFormat)
    const indexFilePath = fsPath.normalize(indexesDir + '/' + fileName)
    const fileContents = 'const ebIndexTargets = ' +
        toStandardJsLiteral(group.pages) + '\n\n' +
        'module.exports = ebIndexTargets\n'

    await fsPromises.writeFile(indexFilePath, fileContents)
    console.log('Writing ' + indexFilePath)
  }

  // Remove any stale or legacy index files that don't match the
  // current output naming patterns for any format.
  await cleanIndexFiles()

  console.log('Done.')
}

// Run the rendering process.
module.exports = buildReferenceIndex
