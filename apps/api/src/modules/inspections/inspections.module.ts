import { Module } from '@nestjs/common';
import { EvidenceController } from './evidence.controller.js';
import { EvidenceAccess } from './evidence.guard.js';
import { EvidenceService } from './evidence.service.js';
import { InspectionsController } from './inspections.controller.js';
import { InspectionsService } from './inspections.service.js';

@Module({
  controllers: [EvidenceController, InspectionsController],
  providers: [EvidenceAccess, EvidenceService, InspectionsService],
})
export class InspectionsModule {}
