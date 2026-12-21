// usage: node metro-prod.mjs <listen-port> <metro-port>
// Serves the dev loop's bundle with dev=false, as a release build runs it: no LogBox toast covering the footer buttons.
import http from 'node:http';
import net from 'node:net';
const [listenPort, metroPort] = process.argv.slice(2).map(Number);
if (!listenPort || !metroPort) throw new Error('usage: node metro-prod.mjs <listen-port> <metro-port>');
const toProd = (url) => url.replace(/([?&])dev=true/g, '$1dev=false');
const server = http.createServer((req, res) => {
  const upstream = http.request(
    { host: '127.0.0.1', port: metroPort, method: req.method, path: toProd(req.url), headers: req.headers },
    (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); }
  );
  upstream.on('error', (error) => { res.writeHead(502); res.end(`Metro on ${metroPort} did not answer: ${error.message}`); });
  req.pipe(upstream);
});
server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(metroPort, '127.0.0.1', () => {
    const lines = [`${req.method} ${toProd(req.url)} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    upstream.write(lines.join('\r\n') + '\r\n\r\n');
    upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});
server.listen(listenPort, '127.0.0.1');
