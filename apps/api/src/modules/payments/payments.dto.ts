import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, Matches, Min, ValidateIf } from 'class-validator';

export class SimulationDto {
  @ApiProperty() @IsInt() @Min(1) n!: number;
  @ApiProperty({ enum: ['pin', 'khqr'] }) @IsIn(['pin', 'khqr']) method!: 'pin' | 'khqr';
  @ApiPropertyOptional()
  @ValidateIf((body: SimulationDto) => body.method === 'pin' || body.pin !== undefined)
  @Matches(/^\d{6}$/)
  pin?: string;
}
