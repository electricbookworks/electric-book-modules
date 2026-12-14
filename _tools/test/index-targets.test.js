const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { execFileSync } = require('node:child_process')
const cheerio = require('cheerio')
const renderIndexTargets = require('../utilities/render-index-targets')
const buildReferenceIndex = require('../run/helpers/reindex/build-reference-index')

const page = String.raw`<html><body><main class="content">
<p>Some <!-- index: formula~ --> text.</p>
<!-- index: ~formula
 another term -->
<!-- a non-index comment -->
\[ x + y \]
<h2 id="heading">Next heading</h2>
<!-- index: list -->
<ul><!-- index: item --><li>List item</li><!-- index: no item --></ul>
<!-- index: rule -->
<hr />
<!-- index: end -->
</main></body></html>`

test('PDF anchors stay before display math, not on the next heading', () => {
  const $ = cheerio.load(page)
  renderIndexTargets($, 'print-pdf')

  const formula = $('#formula--iid-2')
  assert.ok(formula.hasClass('index-target-to'))
  assert.ok(formula.hasClass('index-target-standalone'))
  assert.match(formula.attr('style'), /break-after: avoid/)
  const afterFormulaTargets = $('#another-term--iid-1').get(0).nextSibling
  assert.match(afterFormulaTargets.nextSibling.nextSibling.nodeValue, /\\\[ x \+ y/)
  assert.equal($('#heading').children('.index-target').length, 0)
  assert.ok($('p > #formula--iid-1').hasClass('index-target-from'))
  assert.equal(renderIndexTargets($, 'print-pdf'), false)
})

test('the EPUB database points to shipped XHTML anchors without invalid list children', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'electric-book-index-'))
  const cwd = process.cwd()
  try {
    await fs.mkdir(path.join(dir, '_site', 'book'), { recursive: true })
    await fs.mkdir(path.join(dir, '_data', 'works', 'book'), { recursive: true })
    await fs.writeFile(path.join(dir, '_data', 'settings.yml'), '{}')
    await fs.writeFile(path.join(dir, '_data', 'works', 'book', 'default.yml'),
      'products:\n  epub:\n    files: [chapter, index]\n')
    const chapter = path.join(dir, '_site', 'book', 'chapter.html')
    const index = path.join(dir, '_site', 'book', 'index.html')
    await fs.writeFile(chapter, page)
    await fs.writeFile(index, '<html><body><div class="wrapper"><ul class="reference-index"><li>formula</li></ul></div></body></html>')
    await fs.writeFile(path.join(dir, '_site', 'book', 'package.opf'), '<package />')
    process.chdir(dir)
    function gulp (task) {
      execFileSync(process.execPath, [
        require.resolve('gulp/bin/gulp.js'), task,
        '--cwd', dir, '--gulpfile', path.join(__dirname, '../gulpfile.js'),
        '--book', 'book', '--format', 'epub'
      ])
    }

    gulp('runEpubTransformations')
    await buildReferenceIndex('epub', [{ path: 'book/chapter.html', book: 'book' }])
    gulp('renderIndexCommentsAsTargets')
    gulp('renderIndexListReferences')
    gulp('epubXhtmlLinks')
    gulp('epubXhtmlFiles')

    const shipped = cheerio.load(await fs.readFile(chapter.replace(/\.html$/, '.xhtml'), 'utf8'), { xmlMode: true })
    const links = cheerio.load(await fs.readFile(index.replace(/\.html$/, '.xhtml'), 'utf8'), { xmlMode: true })
    const chapters = require(path.join(dir, '_indexes', 'epub-book-index.js'))
    const ids = chapters[0].map(entry => entry.id)
    assert.deepEqual(ids, [
      'formula--iid-1', 'formula--iid-2', 'another-term--iid-1',
      'list--iid-1', 'item--iid-1', 'rule--iid-1', 'end--iid-1'
    ])
    assert.deepEqual(ids, shipped('.index-target').map((_, node) => shipped(node).attr('id')).get())
    assert.equal(shipped('ul > :not(li)').length, 0)
    assert.equal(shipped('li > .index-target').length, 2)
    assert.equal(shipped('hr > .index-target').length, 0)
    assert.deepEqual(links('.reference-index a').map((_, node) => links(node).attr('href')).get(), [
      'chapter.xhtml#formula--iid-1', 'chapter.xhtml#formula--iid-2'
    ])
  } finally {
    process.chdir(cwd)
    await fs.rm(dir, { recursive: true })
  }
})
