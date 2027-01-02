import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsString, Length, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import type { DeclineReason, OfferInput } from '@ev360/contracts';

export class OfferDto implements OfferInput {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  requestId!: string;

  @ApiProperty({ minimum: 500, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(500)
  @Max(100000)
  price!: number;

  @ApiProperty({ minimum: 0, maximum: 200000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(200000)
  tradeinValue!: number;

  @ApiProperty({ type: 'integer', minimum: 6, maximum: 72 })
  @IsInt()
  @Min(6)
  @Max(72)
  months!: number;
}

const reasons: DeclineReason[] = ['stock', 'condition', 'papers', 'loan', 'other'];

export class DeclineDto {
  @ApiProperty({ enum: reasons })
  @IsIn(reasons)
  reason!: DeclineReason;

  @ApiPropertyOptional({ maxLength: 200 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class PaymentDto {
  @ApiProperty({ type: 'integer', minimum: 1, description: 'Number of the next scheduled repayment.' })
  @IsInt()
  @Min(1)
  n!: number;
}
