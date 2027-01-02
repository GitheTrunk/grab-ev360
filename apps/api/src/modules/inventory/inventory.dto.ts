import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class UnitDto {
  @ApiProperty() @IsString() @Length(1, 100) evId!: string;
  @ApiProperty() @Matches(/\S/) @Length(1, 50) serial!: string;
}
