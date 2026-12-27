#!/usr/bin/env node
// usage: netctl.mjs <backend-port> <proxy-port> <control-port> <mongo-container>
// The phone talks to this proxy so flows can cut the network, lose a reply after the server saved,
// get a real 401 (badtoken) or a real 503 (Mongo paused).
import http from 'node:http';
import release from '../release.json' with { type: 'json' };
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [backendPort, proxyPort, controlPort, mongoContainer] = process.argv.slice(2);
if (!mongoContainer) {
  console.error('usage: netctl.mjs <backend-port> <proxy-port> <control-port> <mongo-container>');
  process.exit(2);
}
let mode = 'pass';
// The test APK reads its update file from 127.0.0.1:8612/version.json; reset.sh reverses that port here.
const updateFile = { ...release, size: 64000000, sha256: 'a'.repeat(64) };
const updateFiles = {
  same: updateFile,
  newer: { ...updateFile, versionCode: release.versionCode + 1, versionName: '99.0.0', changes: ['Faster stock search.'] },
};
let update = 'same';

http
  .createServer((request, response) => {
    if (mode === 'down') return request.socket.destroy();
    const headers = { ...request.headers };
    if (mode === 'badtoken' && headers.authorization) headers.authorization = 'Bearer expired.invalid.token';
    const upstream = http.request(
      { host: '127.0.0.1', port: backendPort, path: request.url, method: request.method, headers },
      (reply) => {
        if (mode === 'dropreply') return reply.resume().on('end', () => request.socket.destroy());
        response.writeHead(reply.statusCode, reply.headers);
        reply.pipe(response);
      }
    );
    upstream.on('error', () => request.socket.destroy());
    request.pipe(upstream);
  })
  .listen(proxyPort, '127.0.0.1');

const docker = (action) => execFileSync('docker', [action, mongoContainer], { stdio: 'ignore' });
const isMongoPaused = () =>
  execFileSync('docker', ['inspect', '-f', '{{.State.Paused}}', mongoContainer]).toString().trim() === 'true';

http
  .createServer((request, response) => {
    const [, kind, value] = new URL(request.url, 'http://control').pathname.split('/');
    if (kind === 'version.json') {
      if (update === 'missing') return response.writeHead(404).end();
      response.writeHead(200, { 'Content-Type': 'application/json' });
      return response.end(JSON.stringify(updateFiles[update]));
    }
    if (kind === 'srd-test.apk') return response.writeHead(404).end();
    if (kind === 'reset') {
      // Async, because reset.sh calls this server back to restore the normal mode.
      return execFile(fileURLToPath(new URL('./reset.sh', import.meta.url)), (error, stdout, stderr) => {
        response.writeHead(error ? 500 : 200, { 'Content-Type': 'text/plain' });
        response.end(error ? `reset.sh failed: ${stderr || error.message}` : 'reset');
      });
    }
    try {
      if (kind === 'mode' && ['pass', 'down', 'badtoken', 'dropreply'].includes(value)) mode = value;
      else if (kind === 'update' && ['same', 'newer', 'missing'].includes(value)) update = value;
      else if (kind === 'mongo' && value === 'pause') isMongoPaused() || docker('pause');
      else if (kind === 'mongo' && value === 'unpause') isMongoPaused() && docker('unpause');
      else if (kind !== 'status') throw new Error(`Unknown control path ${request.url}.`);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ mode, update, mongoPaused: isMongoPaused() }));
    } catch (error) {
      response.writeHead(400, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: error.message }));
    }
  })
  .listen(controlPort, '127.0.0.1');
console.log(`proxy 127.0.0.1:${proxyPort} -> ${backendPort}; control 127.0.0.1:${controlPort}`);
