import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class ReferralDto {
  @ApiProperty() @Matches(/^[a-f0-9]{16}$/i) code!: string;
}
