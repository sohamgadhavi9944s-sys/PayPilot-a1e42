import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const children = []
let stopping = false

function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill('SIGTERM')
  process.exitCode = code
}

function start(label, args) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'development' },
    stdio: 'inherit',
  })
  children.push(child)
  child.on('error', (error) => {
    console.error(`${label} could not start: ${error.message}`)
    stop(1)
  })
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`${label} stopped${code === null ? '' : ` with exit code ${code}`}.`)
      stop(code || 1)
    }
  })
}

process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())
start('PayPilot API', ['--env-file-if-exists=.env', 'api-server.js'])
start('Vite', ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0', '--strictPort'])
