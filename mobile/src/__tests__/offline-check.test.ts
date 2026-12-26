import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { describeOutage, startOfflineCheck } from '../data/offline-check.ts';

/** A screen whose query takes `loadSeconds` to answer or fail, and a server that is up or down. */
function shop({ loadSeconds = 0 } = {}) {
  const world = {
    isServerUp: true,
    isQueryBroken: false,
    queryStatus: 'fulfilled',
    checksAt: [] as number[],
    loadsAt: [] as number[],
  };
  let now = 0;
  const wait = (seconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
  let hasFailed = false;
  async function load() {
    world.loadsAt.push(now);
    world.queryStatus = 'pending';
    await wait(loadSeconds);
    hasFailed = !world.isServerUp || world.isQueryBroken;
    world.queryStatus = hasFailed ? 'rejected' : 'fulfilled';
  }
  const start = () =>
    startOfflineCheck({
      readOutage: () => describeOutage(hasFailed ? [world.queryStatus] : []),
      askServer: async () => {
        world.checksAt.push(now);
        await wait(0);
        if (world.isServerUp) void load();
      },
    });
  async function passSeconds(seconds: number) {
    for (let second = 0; second < seconds; second++) {
      now += 1;
      mock.timers.tick(1000);
      // The check's zero-second answer and the load it starts each need a turn.
      for (let turn = 0; turn < 3; turn++) {
        await new Promise(setImmediate);
        mock.timers.tick(0);
      }
      await new Promise(setImmediate);
    }
  }
  return { world, load, start, passSeconds };
}

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
});

test('nothing is asked while nothing has failed', async () => {
  const { world, start, passSeconds } = shop();
  start();
  await passSeconds(600);
  assert.deepEqual(world.checksAt, []);
  assert.deepEqual(world.loadsAt, []);
});

test('an outage is asked about less and less often, down to once a minute', async () => {
  const { world, load, start, passSeconds } = shop();
  world.isServerUp = false;
  start();
  void load();
  await passSeconds(200);
  assert.deepEqual(world.checksAt, [5, 15, 35, 75, 135, 195]);
});

test('the screen loads again by itself once the server is back, and the asking stops', async () => {
  const { world, load, start, passSeconds } = shop();
  world.isServerUp = false;
  start();
  void load();
  await passSeconds(20);
  world.isServerUp = true;
  await passSeconds(15);
  assert.equal(world.queryStatus, 'fulfilled');
  await passSeconds(300);
  assert.deepEqual(world.checksAt, [5, 15, 35]);
  assert.deepEqual(world.loadsAt, [0, 35]);
});

test('the next outage starts again at 5 s', async () => {
  const { world, load, start, passSeconds } = shop();
  world.isServerUp = false;
  start();
  void load();
  await passSeconds(20);
  world.isServerUp = true;
  await passSeconds(20);
  world.isServerUp = false;
  void load();
  await passSeconds(20);
  assert.deepEqual(world.checksAt, [5, 15, 35, 45, 55]);
});

test('returning to the app starts again at 5 s', async () => {
  const { world, load, start, passSeconds } = shop();
  world.isServerUp = false;
  const stop = start();
  void load();
  await passSeconds(80);
  stop();
  await passSeconds(100);
  assert.deepEqual(world.checksAt, [5, 15, 35, 75]);
  start();
  await passSeconds(15);
  assert.deepEqual(world.checksAt.slice(4), [185, 195]);
});

test('a query that always fails after 15 s rests longer between loads', async () => {
  const { world, load, start, passSeconds } = shop({ loadSeconds: 15 });
  world.isQueryBroken = true;
  start();
  void load();
  await passSeconds(320);
  const rests = world.loadsAt
    .slice(1)
    .map((sentAt, index) => sentAt - (world.loadsAt[index] + 15));
  assert.deepEqual(rests.slice(0, 6), [5, 10, 20, 40, 60, 60]);
});

test('a check that is still waiting is not joined by another', async () => {
  let checks = 0;
  startOfflineCheck({
    readOutage: () => 'failed',
    askServer: () => {
      checks += 1;
      return new Promise(() => {});
    },
  });
  mock.timers.tick(600_000);
  assert.equal(checks, 1);
});

test('an outage counts as loading while any of its queries is being sent again', () => {
  assert.equal(describeOutage([]), 'none');
  assert.equal(describeOutage(['rejected', 'rejected']), 'failed');
  assert.equal(describeOutage(['rejected', 'pending']), 'loading');
});
