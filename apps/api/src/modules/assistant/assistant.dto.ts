import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

class TurnDto {
  @ApiProperty({ enum: ['driver', 'assistant'] }) @IsIn(['driver', 'assistant']) from!:
    'driver' | 'assistant';
  @ApiProperty({ maxLength: 1000 }) @IsString() @MinLength(1) @MaxLength(1000) text!: string;
}

export class AssistantDto {
  @ApiProperty({ maxLength: 500 }) @IsString() @MinLength(1) @MaxLength(500) question!: string;
  @ApiProperty({ enum: ['en', 'km'] }) @IsIn(['en', 'km']) lang!: 'en' | 'km';
  @ApiProperty({ type: [TurnDto], required: false })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => TurnDto)
  history?: TurnDto[];
}
