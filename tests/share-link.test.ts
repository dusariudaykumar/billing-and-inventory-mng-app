import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { setUpTestApp } from './helpers/test-app';

const upload = vi.hoisted(() => ({
  takesMs: 0,
  error: undefined as Error | undefined,
}));

vi.mock('@/lib/cloudinary', () => ({
  uploadFileToCloudinary: async (_file: Buffer, fileName: string) => {
    await new Promise((resolve) => setTimeout(resolve, upload.takesMs));
    if (upload.error) throw upload.error;
    return `https://files.example.test/${fileName}`;
  },
}));

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(() => {
  upload.takesMs = 0;
  upload.error = undefined;
});

const shareBill = async () => {
  const startedAt = Date.now();
  const response = await setup.app.request('POST', '/api/invoice/share-link', {
    bearerToken: setup.token,
    body: {
      invoiceId: 'bill-1',
      invoiceNumber: '101',
      fileType: 'png',
      fileBase64: Buffer.from('bill image').toString('base64'),
    },
  });
  return { ...response, seconds: (Date.now() - startedAt) / 1000 };
};

describe('sharing a bill image', () => {
  it('waits for an upload that takes longer than the 9 s database deadline', async () => {
    upload.takesMs = 10_000;

    const response = await shareBill();

    expect(response.status).toBe(200);
    expect(response.body.data.shareableLink).toMatch(
      /^https:\/\/files\.example\.test\/Invoice_101_/
    );
    expect(response.seconds).toBeGreaterThan(10);
  }, 30_000);

  it('names the upload, not the database, when the upload fails', async () => {
    upload.error = new Error('Request Timeout');

    const response = await shareBill();

    expect(response.status).toBe(500);
    expect(response.body.message).toBe(
      'The bill image could not be uploaded for sharing: Request Timeout. Try again.'
    );
  });
});
