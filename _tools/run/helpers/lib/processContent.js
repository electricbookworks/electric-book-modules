const htmlFilePaths = require('../paths/htmlFilePaths.js')
const replaceNamedEntitiesWithNumeric = require('./replaceNamedEntitiesWithNumeric.js')

// Process all HTML content as strings.
// Useful for simple operations where we don't
// want to parse the doc as HTML, because
// rendering it through an AST will break things.
async function processContent (argv) {
  // get files
  const files = await htmlFilePaths(argv)

  // Finish replacing entities before the next stage reads or rewrites the files.
  await Promise.all(files.map(replaceNamedEntitiesWithNumeric))
}

module.exports = processContent
