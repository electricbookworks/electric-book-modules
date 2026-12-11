// Lint with JS Standard

// Import Node modules
const cheerio = require('gulp-cheerio')
const cheerioCore = require('cheerio')
const gulp = require('gulp')
const tap = require('gulp-tap')
const { pipeline } = require('stream/promises')
const { decode } = require('entities')
const { argv } = require('yargs')

// Local helpers
const { indexTargets } = require('../helpers/paths.js')
const { ebSlugify } = require('../helpers/utilities.js')
const { format } = require('../helpers/args.js')
const htmlFilePaths = require('../../run/helpers/paths/htmlFilePaths.js')
const renderIndexTargets = require('../../utilities/render-index-targets.js')

function indexFilePaths () {
  return htmlFilePaths(argv, null, { allFiles: !argv.book })
}

async function renderIndexCommentsAsTargets () {
  const paths = await indexFilePaths()
  if (paths.length > 0) {
    await pipeline(
      gulp.src(paths, { base: './', allowEmpty: true }),
      tap(file => {
        const $ = cheerioCore.load(file.contents.toString(), { xmlMode: format === 'epub' })
        if (renderIndexTargets($, format)) {
          file.contents = Buffer.from($.html())
        }
      }),
      gulp.dest('./').resume()
    )
  }
}

// Check HTML pages for reference indexes. If we find any,
// look up each list item in the book-index-*.js, and add a link.
// This is a pre-processing alternative to assets/js/index-lists.js,
// which dynamically adds links to reference indexes client-side.
// This pre-processing alternative is necessary for offline formats.
// It duplicates much of what index-lists.js does. So, if you
// update it, you may need to update index-lists.js as well.
async function renderIndexListReferences () {
  const paths = await indexFilePaths()
  await pipeline(
    gulp.src(paths, { base: './', allowEmpty: true }),
    cheerio({
      run: function ($) {
        // Add a link to an entry in a reference index
        function ebIndexAddLink (listItem, pageReferenceSequenceNumber, entry) {
          const link = $('<a>​</a>')
            .attr('href', entry.filename + '#' + entry.id)
            .text(pageReferenceSequenceNumber)

          // Add a class to flag whether this link starts
          // or ends a reference range.
          if (entry.range === 'from' || entry.range === 'to') {
            link.addClass('index-range-' + entry.range)
          } else {
            link.addClass('index-range-none')
          }

          // If the listItem has child lists, insert the link
          // before the first child list. Otherwise, append the link.
          if ($(listItem).find('ul').length > 0) {
            link.insertBefore($(listItem).find('ul'))
          } else {
            link.appendTo(listItem)
          }
        }

        // Add a link to a specific reference-index entry
        function ebIndexFindLinks (listItem, ebIndexTargets) {
          listItem = $(listItem)
          const nestingLevel = listItem.parentsUntil('.reference-index').length / 2

          // We're already looping through all `li`, even descendants.
          // For each one, contruct its tree from its parent nodes.
          // When we look up this entry in the db, we'll compare
          // the constructed tree with the real one in the index 'database'.
          const listItemTree = []

          // If a list item has a parent list item, add its
          // text value to the beginning of the tree array.
          // Iterate up the tree to each possible parent.

          // If the list item has a first child that contains text
          // use that text; otherwise use the entire list item's text.

          // Get the text value of an li without its children
          // or any index links already added by this process.
          function getListItemText (li) {
            const listItemClone = li.clone()
            listItemClone.find('ul').remove()
            listItemClone.find('a').remove()

            // If page refs have already been added to the li,
            // we don't want those in the text. They appear after
            // a line break, so we regex everything from that \n.
            // We need the tag names of HTML, but not the symbols, in the slug.
            // So we have to decode the HTML first to remove encoded HTML.
            const text = decode(listItemClone.html())
            return text
          }

          listItemTree.push(getListItemText(listItem))

          function buildTree (listItem) {
            if (listItem.parent() &&
                                listItem.parent().closest('li').contents()[0]) {
              listItemTree.unshift(getListItemText(listItem.parent().closest('li')))
              buildTree(listItem.parent().closest('li'))
            }
          }

          if (nestingLevel > 0) {
            buildTree(listItem)
          }

          // Reconstruct the reference's text value from the tree
          // and save its slug.
          const listItemSlug = ebSlugify(listItemTree.join(' \\ '), true)

          // Look through the index 'database' of targets
          // Each child in the ebIndexTargets array represents
          // the index anchor targets on one HTML page.

          // Set this counter here, so that links are numbered
          // sequentially across target HTML files
          // (e.g. if a range spans two HTML files)
          let pageReferenceSequenceNumber = 1

          ebIndexTargets.forEach(function (pageEntries) {
            // Find this entry's page numbers
            let rangeOpen = false
            pageEntries.forEach(function (entry) {
              if (entry.entrySlug === listItemSlug) {
                // If a 'from' link has started a reference range,
                // skip links till the next 'to' link that closes the range.
                if (entry.range === 'from') {
                  rangeOpen = true
                  ebIndexAddLink(listItem, pageReferenceSequenceNumber, entry)
                  pageReferenceSequenceNumber += 1
                }
                if (rangeOpen) {
                  if (entry.range === 'to') {
                    ebIndexAddLink(listItem, pageReferenceSequenceNumber, entry)
                    pageReferenceSequenceNumber += 1
                    rangeOpen = false
                  }
                } else {
                  ebIndexAddLink(listItem, pageReferenceSequenceNumber, entry)
                  pageReferenceSequenceNumber += 1
                }
              }
            })
          })
        }

        // Get all the indexes on the page, and start processing them.
        function ebIndexPopulate (ebIndexTargets) {
          // Don't do this if the list links are already loaded.
          if ($('.wrapper').attr('data-index-list') === 'loaded') {
            return
          }

          const listItems = $('.reference-index li')

          if (listItems.length > 0) {
            listItems.each(function () {
              ebIndexFindLinks(this, ebIndexTargets)
            })
          }
        }

        const indexLists = $('.reference-index')
        if (indexLists.length > 0) {
          let indexListsProcessed = 0
          indexLists.each(function () {
            // paths.js already loads the index targets for the current
            // book, language and output format, so we use them directly.
            ebIndexPopulate(indexTargets)

            // Flag when we're done
            indexListsProcessed += 1
            if (indexListsProcessed === indexLists.length ||
                                indexLists.length === 1) {
              $('.wrapper').attr('data-index-list', 'loaded')
            }
          })
        }
      },
      parserOptions: {
        // XML mode necessary for epub output
        // and must be false for PDF output
        xmlMode: format === 'epub' ? 'true' : 'false'
      }
    }),
    gulp.dest('./').resume()
  )
}

exports.renderIndexCommentsAsTargets = renderIndexCommentsAsTargets
exports.renderIndexListReferences = renderIndexListReferences
