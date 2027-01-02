import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { STORE, SupabaseStore, demoEnabled, type Store } from '../../store.js';
import { PHOTO_LIMIT } from './evidence.guard.js';

const BUCKET = 'ev360-inspections';
export const LINK_SECONDS = 60;
export interface InspectionPhoto {
  buffer: Buffer;
  mimetype: string;
}

// The caller's filename, including any extension or path separators, is never used.
function objectKey(dealer: string, request: string) {
  return (
    createHash('sha256')
      .update(JSON.stringify([dealer, request]))
      .digest('hex') + '.jpg'
  );
}

async function normalizedPhoto(photo: InspectionPhoto) {
  if (photo.buffer.length > PHOTO_LIMIT) throw new PayloadTooLargeException();
  try {
    const image = sharp(photo.buffer, { limitInputPixels: 16_000_000, failOn: 'warning' });
    const { format, pages } = await image.metadata();
    if (
      (format !== 'jpeg' && format !== 'png') ||
      photo.mimetype !== 'image/' + format ||
      (pages && pages > 1)
    ) {
      throw new Error('Invalid photo');
    }
    // Re-encode only decoded pixels. This removes EXIF location data and trailing content.
    return await image
      .autoOrient()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new BadRequestException('Upload a valid JPEG or PNG photo up to 16 megapixels');
  }
}

@Injectable()
export class EvidenceService {
  constructor(@Inject(STORE) private readonly store: Store) {}

  private async bucket() {
    if (demoEnabled() || !(this.store instanceof SupabaseStore)) throw new NotFoundException();
    const { storage } = this.store.sb;
    const { data, error } = await storage.getBucket(BUCKET);
    if (error || data?.public !== false) throw new ServiceUnavailableException();
    return storage.from(BUCKET);
  }

  async upload(dealer: string, request: string, photo: InspectionPhoto) {
    const jpeg = await normalizedPhoto(photo);
    if (jpeg.length > PHOTO_LIMIT) throw new PayloadTooLargeException();
    const storage = await this.bucket();
    const { error } = await storage.upload(objectKey(dealer, request), jpeg, {
      upsert: false,
      contentType: 'image/jpeg',
      cacheControl: '0',
    });
    if (error) {
      if (error.status === 409 || error.statusCode === '409' || error.name === 'Duplicate') {
        throw new ConflictException('Inspection photo already stored');
      }
      throw new ServiceUnavailableException();
    }
    return { stored: true };
  }

  async read(dealer: string, request: string) {
    const storage = await this.bucket();
    const { data, error } = await storage.createSignedUrl(objectKey(dealer, request), LINK_SECONDS);
    if (error || !data?.signedUrl) throw new NotFoundException();
    return { url: data.signedUrl, expiresIn: LINK_SECONDS };
  }
}
