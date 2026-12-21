import net from 'net';
import { AddressInfo } from 'net';

/** A TCP proxy to MongoDB that can stop forwarding while keeping every connection open, as a stalled network does. */
export const startHangingProxy = async (targetPort: number) => {
  let isHanging = false;
  const sockets = new Set<net.Socket>();

  const server = net.createServer((client) => {
    const upstream = net.connect(targetPort, '127.0.0.1');
    for (const [from, to] of [
      [client, upstream],
      [upstream, client],
    ]) {
      sockets.add(from);
      from.on('data', (chunk) => {
        if (!isHanging) to.write(chunk);
      });
      from.on('close', () => to.destroy());
      from.on('error', () => to.destroy());
    }
  });
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );

  const closeEverySocket = () => {
    sockets.forEach((socket) => socket.destroy());
    sockets.clear();
  };

  return {
    uri: `mongodb://127.0.0.1:${
      (server.address() as AddressInfo).port
    }/test?directConnection=true`,
    hang: () => {
      isHanging = true;
    },
    // The proxy drops bytes while hanging, so it closes every connection that may have lost some.
    resume: () => {
      isHanging = false;
      closeEverySocket();
    },
    stop: async () => {
      closeEverySocket();
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
