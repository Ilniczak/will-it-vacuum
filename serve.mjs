// A small static server, so the demo needs nothing beyond Node.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const root = import.meta.dirname,
  port = +process.env.PORT || 4173
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml'
}
http
  .createServer((req, res) => {
    let file
    try {
      file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    } catch {
      res.writeHead(400).end()
      return
    }
    if (file.endsWith(path.sep)) file += 'index.html'
    if (
      !file.startsWith(root + path.sep) ||
      path
        .relative(root, file)
        .split(path.sep)
        .some((p) => p.startsWith('.'))
    ) {
      res.writeHead(404).end()
      return
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end('Not found')
        return
      }
      res
        .writeHead(200, {
          'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        })
        .end(data)
    })
  })
  .on('error', (err) => {
    if (err.code !== 'EADDRINUSE') throw err
    console.error(`Something else is using port ${port}. Try another: PORT=${port + 1} npm start`)
    process.exitCode = 1
  })
  .listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
