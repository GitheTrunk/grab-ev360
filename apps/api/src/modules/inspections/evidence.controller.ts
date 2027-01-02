import {
  Controller,
  FileTypeValidator,
  Get,
  Inject,
  Param,
  ParseFilePipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Actor, Role, InspectionWrite } from '../../common/access.js';
import { EvidenceAccess, PHOTO_LIMIT } from './evidence.guard.js';
import { EvidenceService, type InspectionPhoto, LINK_SECONDS } from './evidence.service.js';

const validatePhoto = new ParseFilePipe({
  validators: [
    new FileTypeValidator({ fileType: /^image\/(jpeg|png)$/, errorMessage: 'Upload a PNG or JPEG photo' }),
  ],
});

@Role('dealer')
@UseGuards(EvidenceAccess)
@ApiTags('Inspection evidence')
@Controller('dealer/requests/:requestId/inspection/evidence')
export class EvidenceController {
  constructor(@Inject(EvidenceService) private readonly service: EvidenceService) {}

  @InspectionWrite()
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: PHOTO_LIMIT, files: 1, fields: 0, parts: 2 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'One JPEG or PNG up to 2 MiB and 16 megapixels',
        },
      },
    },
  })
  @ApiCreatedResponse({
    schema: { type: 'object', required: ['stored'], properties: { stored: { type: 'boolean' } } },
  })
  @ApiResponse({ status: 413, description: 'Photo exceeds the upload limit' })
  upload(
    @Actor() dealer: string,
    @Param('requestId') requestId: string,
    @UploadedFile(validatePhoto) photo: InspectionPhoto,
  ) {
    return this.service.upload(dealer, requestId, photo);
  }

  @Get()
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['url', 'expiresIn'],
      properties: {
        url: { type: 'string', format: 'uri' },
        expiresIn: { type: 'integer', example: LINK_SECONDS },
      },
    },
  })
  read(@Actor() dealer: string, @Param('requestId') requestId: string) {
    return this.service.read(dealer, requestId);
  }
}
