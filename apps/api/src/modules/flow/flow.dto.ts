import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import type { DealerContactInput, EvInput, PlanInput, VType } from '@ev360/contracts';

const vehicles: VType[] = ['2W', '3W', '4W'];
const methods = ['pin', 'khqr'] as const;
export const problems = ['brakes', 'tyres', 'battery', 'other'] as const;

export class PlacesQuery {
  @ApiProperty({ enum: ['check', 'pickup', 'repair'] })
  @IsIn(['check', 'pickup', 'repair'])
  kind!: 'check' | 'pickup' | 'repair';

  @ApiPropertyOptional({ description: 'The EV and the plan. Required for a vehicle check.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 128)
  evId?: string;

  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 128)
  productId?: string;
}

export class TimeDto {
  @ApiProperty({ description: 'A time the dealer opened.' })
  @IsString()
  @Length(1, 128)
  timeId!: string;
}

export class TradeInDto extends TimeDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  evId!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 128)
  productId!: string;

  @ApiProperty({ type: 'integer', minimum: 6, maximum: 72 })
  @IsInt()
  @Min(6)
  @Max(72)
  months!: number;
}

export class PayDto {
  @ApiProperty({ enum: methods })
  @IsIn(methods)
  method!: 'pin' | 'khqr';

  @ApiPropertyOptional({ description: 'Demonstration PIN. Required with the method pin.' })
  @ValidateIf((body: PayDto) => body.method === 'pin' || body.pin !== undefined)
  @Matches(/^\d{6}$/)
  pin?: string;
}

export class PayEarlyDto extends PayDto {
  @ApiProperty({ minimum: 0.01, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  amount!: number;
}

export class DailyDto {
  @ApiProperty()
  @IsBoolean()
  on!: boolean;

  @ApiPropertyOptional({ description: 'Required to turn it on.' })
  @ValidateIf((body: DailyDto) => body.on === true || body.pin !== undefined)
  @Matches(/^\d{6}$/)
  pin?: string;
}

export class MoreTimeDto {
  @ApiProperty({ type: 'integer', minimum: 1, description: 'Number of the next payment.' })
  @IsInt()
  @Min(1)
  n!: number;
}

export class ProblemDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @Length(1, 200)
  @Matches(/\S/)
  text!: string;
}

export class RepairDto extends TimeDto {
  @ApiProperty({ enum: problems })
  @IsIn(problems)
  problem!: (typeof problems)[number];
}

export class OpenTimeDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.+(?:Z|[+-]\d{2}:\d{2})$/)
  at!: string;
}

export class ContactDto implements DealerContactInput {
  @ApiProperty({ maxLength: 16, description: 'Drivers can call this number.' })
  @Matches(/^\+?[0-9 ]{8,16}$/)
  phone!: string;

  @ApiProperty({ maxLength: 120 })
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  address!: string;
}

export class CheckDto {
  @ApiProperty({
    minimum: 0,
    maximum: 200000,
    description: 'Final value of the old vehicle. 0 without a trade-in.',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(200000)
  value!: number;
}

export class EvDto implements EvInput {
  @ApiProperty({ enum: vehicles })
  @IsIn(vehicles)
  type!: VType;

  @ApiProperty({ maxLength: 60 })
  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  model!: string;

  @ApiProperty({ minimum: 500, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(500)
  @Max(100000)
  price!: number;

  @ApiProperty({ type: 'integer', minimum: 10, maximum: 1000 })
  @IsInt()
  @Min(10)
  @Max(1000)
  range_km!: number;

  @ApiProperty({ minimum: 1, maximum: 60 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(60)
  kwh_100km!: number;

  @ApiProperty({ type: 'integer', minimum: 0, maximum: 999 })
  @IsInt()
  @Min(0)
  @Max(999)
  stock!: number;

  @ApiProperty()
  @IsBoolean()
  shown!: boolean;
}

/** What a dealer writes. The status is never accepted from the browser. */
export class PlanDto implements PlanInput {
  @ApiProperty({ maxLength: 60 })
  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  name!: string;

  @ApiProperty({ isArray: true, enum: vehicles })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(vehicles, { each: true })
  types!: VType[];

  @ApiProperty({ type: 'array', items: { type: 'integer', minimum: 6, maximum: 36 } })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(31)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(6, { each: true })
  @Max(36, { each: true })
  terms!: number[];

  @ApiProperty({ minimum: 0, maximum: 90 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(90)
  min_down_pct!: number;

  @ApiProperty({ minimum: 0, maximum: 18, description: 'Interest in percent a year.' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(18)
  fee_pct!: number;

  @ApiProperty({ minimum: 0, maximum: 10000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  min_earn_month!: number;

  @ApiProperty({ type: 'integer', minimum: 0, maximum: 120 })
  @IsInt()
  @Min(0)
  @Max(120)
  min_months_driving!: number;

  @ApiProperty({ minimum: 5, maximum: 30 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(5)
  @Max(30)
  share_pct!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  smallest!: number;

  @ApiProperty({ minimum: 1, maximum: 1000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1000)
  nothing_under!: number;
}

export class SendBackDto {
  @ApiProperty({ maxLength: 300 })
  @IsString()
  @Length(1, 300)
  @Matches(/\S/)
  note!: string;
}
