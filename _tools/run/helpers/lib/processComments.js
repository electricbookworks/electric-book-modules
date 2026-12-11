const spawn = require('cross-spawn')
const logProcess = require('./logProcess.js')

// Process index comments as targets in output HTML
async function processComments (work, language, { format, configs }) {
  const args = ['renderIndexCommentsAsTargets', '--book', work, '--format', format]
  if (language) {
    args.push('--language', language)
  }
  if (configs) {
    args.push('--configs', configs)
  }
  if (!await logProcess(spawn('gulp', args), 'Index comments')) {
    throw new Error('Could not render index targets for ' + (language ? `${work}/${language}` : work))
  }
}

module.exports = processComments
