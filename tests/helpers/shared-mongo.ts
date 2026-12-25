import type { TestProject } from 'vitest/node';
import { startReplicaSet } from './replica-set';

declare module 'vitest' {
  export interface ProvidedContext {
    sharedMongoUri: string;
  }
}

export default async function startSharedMongo(project: TestProject) {
  const replSet = await startReplicaSet();
  project.provide('sharedMongoUri', replSet.getUri());
  return async () => {
    await replSet.stop();
  };
}
