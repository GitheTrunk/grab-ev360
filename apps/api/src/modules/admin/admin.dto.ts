import { ApiProperty, ApiPropertyOptional, IntersectionType, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  IsUUID,
  Matches,
  Length,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type {
  DealerKind,
  Product,
  VType,
  DealerRole,
  CreateDealerInput,
  EnergyInput,
  ProductSample,
  UpdateUserInput,
} from '@ev360/contracts';

const vehicles: VType[] = ['2W', '3W', '4W'];
const id = /^[a-zA-Z0-9_-]{1,128}$/;
const ymd = /^\d{4}-\d{2}-\d{2}$/;
const given = (_obj: unknown, value: unknown) => value !== undefined;
const filled = (_obj: unknown, value: unknown) => value !== undefined && value !== null;
const dealerKinds: DealerKind[] = ['dealer', 'repair', 'both'];
const dealerRoles: DealerRole[] = ['manager', 'inspector', 'viewer'];

export class CreateDealerDto implements CreateDealerInput {
  @ApiProperty({ enum: dealerRoles })
  @IsIn(dealerRoles)
  dealerRole!: DealerRole;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Confirmed unassigned Supabase user. Outside demo mode give this or email.',
  })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsUUID()
  authUserId?: string;

  @ApiPropertyOptional({
    format: 'email',
    maxLength: 254,
    description:
      'Sign-in email of a confirmed unassigned account. Outside demo mode give this or authUserId.',
  })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsEmail()
  @Length(3, 254)
  email?: string;

  @ApiPropertyOptional({ description: 'Existing dealership. Omit name, area and types when linking a user.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @Matches(/^[a-zA-Z0-9_-]{1,128}$/)
  dealerId?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 100)
  @Matches(/\S/)
  name?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 100)
  @Matches(/\S/)
  area?: string;

  @ApiPropertyOptional({ enum: vehicles, isArray: true })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(vehicles, { each: true })
  types?: VType[];

  @ApiPropertyOptional({ maxLength: 16, description: 'Drivers can call this number.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @Matches(/^\+?[0-9 ]{8,16}$/)
  phone?: string;

  @ApiPropertyOptional({ maxLength: 120, description: 'Where drivers go for a visit.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  address?: string;

  @ApiPropertyOptional({ enum: dealerKinds })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsIn(dealerKinds)
  kind?: DealerKind;

  @ApiPropertyOptional({ description: 'Staff saw the licence, the tax paper and the bank account.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  papersChecked?: boolean;
}

export class UpdateUserDto implements UpdateUserInput {
  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ enum: dealerRoles })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsIn(dealerRoles)
  dealerRole?: DealerRole;
}

/** Settings next to the plan itself. Without them the product has no limits of its own. */
class ProductRulesDto {
  @ApiPropertyOptional({ nullable: true, maxLength: 20, description: 'Letters, numbers and dashes. Unique.' })
  @ValidateIf(filled)
  @Matches(/^[a-zA-Z0-9][a-zA-Z0-9-]{1,19}$/)
  code?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, description: 'Smallest amount to borrow.' })
  @ValidateIf(given)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  min_balance?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, description: 'Largest amount to borrow.' })
  @ValidateIf(given)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  max_balance?: number;

  @ApiPropertyOptional({ isArray: true, type: String, description: 'Dealer ids. Empty: every dealer.' })
  @ValidateIf(given)
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @Matches(id, { each: true })
  dealers?: string[];

  @ApiPropertyOptional({ type: 'integer', minimum: 0, maximum: 15 })
  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(15)
  grace_days?: number;

  @ApiPropertyOptional()
  @ValidateIf(given)
  @IsBoolean()
  early_allowed?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 5, description: 'Percent of what is still owed.' })
  @ValidateIf(given)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(5)
  early_fee_pct?: number;

  @ApiPropertyOptional({ format: 'date', nullable: true })
  @ValidateIf(filled)
  @Matches(ymd)
  starts_on?: string | null;

  @ApiPropertyOptional({ format: 'date', nullable: true })
  @ValidateIf(filled)
  @Matches(ymd)
  ends_on?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100, description: 'Daily payment: the smallest amount.' })
  @ValidateIf(given)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  smallest?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 1000,
    description: 'Daily payment: nothing on a day under this.',
  })
  @ValidateIf(given)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  nothing_under?: number;
}

class ProductBaseDto implements Omit<Product, 'id'> {
  @ApiProperty({ maxLength: 60 })
  @IsString()
  @Length(1, 60)
  name!: string;

  @ApiProperty({ isArray: true, enum: vehicles })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(vehicles, { each: true })
  types!: VType[];

  @ApiProperty({ type: 'array', items: { type: 'integer', minimum: 6, maximum: 72 } })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(67)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(6, { each: true })
  @Max(72, { each: true })
  terms!: number[];

  @ApiProperty({ minimum: 0, maximum: 90 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(90)
  min_down_pct!: number;

  @ApiProperty({ minimum: 0, maximum: 18 })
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

  @ApiProperty()
  @IsBoolean()
  needs_approval!: boolean;

  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}

export class ProductDto extends IntersectionType(ProductBaseDto, ProductRulesDto) {}

export class SampleDto implements ProductSample {
  @ApiProperty({ enum: vehicles })
  @IsIn(vehicles)
  type!: VType;

  @ApiProperty({ minimum: 500, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(500)
  @Max(100000)
  price!: number;

  @ApiProperty({ minimum: 0, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  tradein_value!: number;

  @ApiProperty({ minimum: 0, maximum: 1000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  earn_day!: number;

  @ApiProperty({ minimum: 0, maximum: 1000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  loans_day!: number;

  @ApiProperty({ type: 'integer', minimum: 0, maximum: 600 })
  @IsInt()
  @Min(0)
  @Max(600)
  months_driving!: number;
}

export class TestProductDto {
  @ApiProperty({ type: ProductDto })
  @ValidateNested()
  @Type(() => ProductDto)
  product!: ProductDto;

  @ApiProperty({ type: SampleDto })
  @ValidateNested()
  @Type(() => SampleDto)
  sample!: SampleDto;
}

export class EnergyDto implements EnergyInput {
  @ApiProperty({ minimum: 0.1, maximum: 10, description: 'Dollars for a litre of fuel.' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.1)
  @Max(10)
  fuel_litre!: number;

  @ApiProperty({ minimum: 0.01, maximum: 5, description: 'Dollars for a kWh.' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.01)
  @Max(5)
  kwh!: number;

  @ApiProperty({ maxLength: 200, description: 'Where the prices come from, and when.' })
  @IsString()
  @Length(1, 200)
  @Matches(/\S/)
  source!: string;
}

export class ReportQuery {
  @ApiPropertyOptional({ format: 'date', description: 'Without it: the last six months.' })
  @ValidateIf(given)
  @Matches(ymd)
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @ValidateIf(given)
  @Matches(ymd)
  to?: string;

  @ApiPropertyOptional({ enum: vehicles })
  @ValidateIf(given)
  @IsIn(vehicles)
  type?: VType;
}

export class ProductPatchDto extends PartialType(ProductDto, { skipNullProperties: false }) {}

export class EvPatchDto {
  @ApiPropertyOptional({ type: 'integer', minimum: 0, maximum: 1000 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(1000)
  stock?: number;

  @ApiPropertyOptional({ minimum: 500, maximum: 100000 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(500)
  @Max(100000)
  price?: number;
}
