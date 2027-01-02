import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { AccountRole } from '../../common/access.js';
import { SCOPES } from '../../session.js';

export class SignInDto {
  @ApiProperty({ enum: ['driver', 'dealer', 'admin'] })
  @IsIn(['driver', 'dealer', 'admin'])
  role!: AccountRole;

  @ApiPropertyOptional({ description: 'Account email, or the dealer code in an isolated demo.' })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString()
  @MaxLength(254)
  code?: string;

  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString()
  @Length(1, 200)
  password!: string;
}

export class ExchangeDto {
  @ApiProperty()
  @IsString()
  @Length(1, 2048)
  code!: string;
}

export class AuthorizationDto {
  @ApiProperty({ enum: [...SCOPES], isArray: true })
  @IsArray()
  @ArrayMaxSize(SCOPES.length)
  @ArrayUnique()
  @IsIn(SCOPES, { each: true })
  scopes!: string[];
}
