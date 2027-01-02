import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, Max, Min, ValidateIf } from 'class-validator';

// Earlier v1 clients sent an empty body. If a review is supplied all three fields are required.
function supplied(input: ReviewedOfferDto) {
  return input.price !== undefined || input.tradein_value !== undefined || input.months !== undefined;
}

export class ReviewedOfferDto {
  @ApiPropertyOptional({ minimum: 500, maximum: 100000 })
  @ValidateIf(supplied)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(500)
  @Max(100000)
  price?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 200000 })
  @ValidateIf(supplied)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(200000)
  tradein_value?: number;

  @ApiPropertyOptional({ type: 'integer', minimum: 6, maximum: 72 })
  @ValidateIf(supplied)
  @IsInt()
  @Min(6)
  @Max(72)
  months?: number;
}
