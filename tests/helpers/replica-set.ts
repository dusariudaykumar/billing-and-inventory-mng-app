import { MongoMemoryReplSet } from 'mongodb-memory-server';

export const startReplicaSet = () =>
  MongoMemoryReplSet.create({
    binary: { version: '8.0.4' },
    // MongoDB can need more than the default 10 s to start on a busy machine.
    instanceOpts: [{ launchTimeout: 60_000 }],
    replSet: {
      count: 1,
      storageEngine: 'wiredTiger',
      args: ['--setParameter', 'enableTestCommands=1'],
    },
  });
