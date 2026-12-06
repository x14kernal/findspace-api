import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { redis } from '../../src/database/redis';
import { addWorkspace, authed, cleanup, loginUser, makePng } from '../helpers';
import { storage } from '../../src/integrations/storage/storage.client';
import { PATHS } from '../constants';
import { ERROR_CODES, SUCCESS_CODES } from '../../src/i18n';
import { workspaceImagesRepository } from '../../src/modules/workspace-images/workspace-images.repository';
import { randomUUID } from 'node:crypto';
import { db } from '../../src/prisma/db';

vi.mock('../../src/integrations/storage/storage.client', () => ({
  storage: {
    upload: vi.fn(),
    remove: vi.fn(),
    getPublicUrl: (key: string) => `https://files.test/${key}`,
    getKeyFromUrl: (url: string) => url.replace('https://files.test/', ''),
  },
}));
beforeEach(() => vi.clearAllMocks());

beforeAll(() => redis.connect());
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

const ownerWithWorkspace = async () => {
  const { accessToken } = await loginUser('owner');
  await addWorkspace(accessToken);
  return accessToken;
};

const upload = async (token: string, altText?: string) => {
  const req = authed('post', PATHS.workspaceImages, token).attach('image', await makePng(), {
    filename: 'room.png',
    contentType: 'image/png',
  });
  return altText ? req.field('altText', altText) : req;
};

describe('POST /owner/workspace/images', () => {
  it('the first image is primary', async () => {
    const token = await ownerWithWorkspace();

    const res = await upload(token);

    expect(res.statusCode).toBe(201);
    expect(res.body.code).toBe(SUCCESS_CODES.WORKSPACE_IMAGE_ADDED);
    expect(res.body.data.isPrimary).toBe(true);
    expect(res.body.data.url).toMatch(/^https:\/\/files\.test\/.+\.webp$/);
    expect(res.body.data).not.toHaveProperty('workspaceId');

    expect(storage.upload).toHaveBeenCalledOnce();
    expect(vi.mocked(storage.upload).mock.calls[0]![0].contentType).toBe('image/webp');
  });

  it('the second image is not primary, and keeps its altText', async () => {
    const token = await ownerWithWorkspace();
    await upload(token);

    const res = await upload(token, 'Front desk');

    expect(res.statusCode).toBe(201);
    expect(res.body.data.isPrimary).toBe(false);
    expect(res.body.data.altText).toBe('Front desk');
  });

  it('returns 409 when the workspace has the max images', async () => {
    const token = await ownerWithWorkspace();
    for (let i = 0; i < 3; i++) {
      const ok = await upload(token);
      expect(ok.statusCode).toBe(201);
    }

    const res = await upload(token);

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.WORKSPACE_IMAGES_CAPACITY_IS_USED);
    expect(storage.upload).toHaveBeenCalledTimes(3);
  });

  it('returns 400 when no file is sent', async () => {
    const token = await ownerWithWorkspace();

    // a text field makes the request multipart, so the body exists
    const res = await authed('post', PATHS.workspaceImages, token).field('altText', 'no file');

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.FILE_MISSING);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('returns 415 when the file is not an image', async () => {
    const token = await ownerWithWorkspace();

    const res = await authed('post', PATHS.workspaceImages, token).attach(
      'image',
      Buffer.from('not an image'),
      { filename: 'fake.png', contentType: 'image/png' },
    );

    expect(res.statusCode).toBe(415);
    expect(res.body.error.code).toBe(ERROR_CODES.FILE_TYPE_NOT_SUPPORTED);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('returns 403 for a customer', async () => {
    const { accessToken } = await loginUser('customer');

    const res = await upload(accessToken);

    expect(res.statusCode).toBe(403);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('returns 404 when the owner has no workspace', async () => {
    const { accessToken } = await loginUser('owner');

    const res = await upload(accessToken);

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.WORKSPACE_NOT_FOUND);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('deletes the new file when saving the row fails', async () => {
    const token = await ownerWithWorkspace();
    vi.spyOn(workspaceImagesRepository, 'create').mockRejectedValueOnce(new Error('db failed'));

    const res = await upload(token);

    expect(res.statusCode).toBe(500);
    const uploadedKey = vi.mocked(storage.upload).mock.calls[0]![0].key;
    expect(storage.remove).toHaveBeenCalledWith(uploadedKey);
  });
});

// ---------------

const setPrimary = (token: string, imageId: string) =>
  authed('patch', PATHS.workspaceImagePrimary(imageId), token);

describe('PATCH /owner/workspace/images/:imageId/primary', () => {
  it('makes the image primary and removes the mark from the old one', async () => {
    const token = await ownerWithWorkspace();
    const first = await upload(token);
    const second = await upload(token);
    expect(first.body.data.isPrimary).toBe(true);
    expect(second.body.data.isPrimary).toBe(false);

    const res = await setPrimary(token, second.body.data.id);

    expect(res.statusCode).toBe(200);
    expect(res.body.code).toBe(SUCCESS_CODES.WORKSPACE_IMAGE_PRIMARY_UPDATED);
    expect(res.body.data.id).toBe(second.body.data.id);
    expect(res.body.data.isPrimary).toBe(true);
    expect(res.body.data).not.toHaveProperty('workspaceId');

    const old = await db.orm.public.Image.where({ id: first.body.data.id }).first();
    expect(old!.isPrimary).toBe(false);
  });

  it('returns 200 when the image is already primary', async () => {
    const token = await ownerWithWorkspace();
    const first = await upload(token);

    const res = await setPrimary(token, first.body.data.id);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.isPrimary).toBe(true);
  });

  it("returns 404 for another owner's image", async () => {
    const tokenA = await ownerWithWorkspace();
    const image = await upload(tokenA);
    const tokenB = await ownerWithWorkspace();

    const res = await setPrimary(tokenB, image.body.data.id);

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
  });

  it('returns 404 for an unknown image', async () => {
    const token = await ownerWithWorkspace();

    const res = await setPrimary(token, randomUUID());

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
  });

  it('returns 400 for a bad id', async () => {
    const token = await ownerWithWorkspace();

    const res = await setPrimary(token, 'not-a-uuid');

    expect(res.statusCode).toBe(400);
  });

  it('returns 403 for a customer', async () => {
    const { accessToken } = await loginUser('customer');

    const res = await setPrimary(accessToken, randomUUID());

    expect(res.statusCode).toBe(403);
  });
});

// ----------------

const removeImage = (token: string, imageId: string) =>
  authed('delete', PATHS.workspaceImage(imageId), token);

const findImage = (id: string) => db.orm.public.Image.where({ id }).first();

describe('DELETE /owner/workspace/images/:imageId', () => {
  it('deletes the row and the file', async () => {
    const token = await ownerWithWorkspace();
    await upload(token);
    const second = await upload(token);

    const res = await removeImage(token, second.body.data.id);

    expect(res.statusCode).toBe(200);
    expect(res.body.code).toBe(SUCCESS_CODES.WORKSPACE_IMAGE_DELETED);
    expect(await findImage(second.body.data.id)).toBeNull();
    expect(storage.remove).toHaveBeenCalledWith(storage.getKeyFromUrl(second.body.data.url));
  });

  it('makes the oldest image primary when the primary is deleted', async () => {
    const token = await ownerWithWorkspace();
    const first = await upload(token);
    const second = await upload(token);
    const third = await upload(token);

    const res = await removeImage(token, first.body.data.id);

    expect(res.statusCode).toBe(200);
    expect((await findImage(second.body.data.id))!.isPrimary).toBe(true);
    expect((await findImage(third.body.data.id))!.isPrimary).toBe(false);
  });

  it('deletes the only image and removes its file', async () => {
    const token = await ownerWithWorkspace();
    const only = await upload(token);

    const res = await removeImage(token, only.body.data.id);

    expect(res.statusCode).toBe(200);
    expect(await findImage(only.body.data.id)).toBeNull();
    expect(storage.remove).toHaveBeenCalledOnce();
  });

  it("returns 404 for another owner's image, and keeps it", async () => {
    const tokenA = await ownerWithWorkspace();
    const image = await upload(tokenA);
    const tokenB = await ownerWithWorkspace();

    const res = await removeImage(tokenB, image.body.data.id);

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
    expect(await findImage(image.body.data.id)).not.toBeNull();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('returns 400 for a bad id', async () => {
    const token = await ownerWithWorkspace();

    const res = await removeImage(token, 'not-a-uuid');

    expect(res.statusCode).toBe(400);
  });

  it('returns 403 for a customer', async () => {
    const { accessToken } = await loginUser('customer');

    const res = await removeImage(accessToken, randomUUID());

    expect(res.statusCode).toBe(403);
  });
});
