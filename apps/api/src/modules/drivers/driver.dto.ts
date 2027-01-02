import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsISO8601,
  IsNumber,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import type { DetailsInput } from '@ev360/contracts';

export class DriverDetailsDto implements DetailsInput {
  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  tradeIn?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  vehicleLoan?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  perDay?: number;
}

export class OfferRequestDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  evId!: string;

  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 128)
  productId?: string;
}

export class HandoverDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.+(?:Z|[+-]\d{2}:\d{2})$/)
  at!: string;
}
