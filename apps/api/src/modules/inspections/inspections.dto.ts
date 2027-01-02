import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Length, Matches, Max, Min } from 'class-validator';

export class InspectionDto {
  @ApiProperty({ minimum: 0, maximum: 100000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  value!: number;
  @ApiProperty() @Matches(/\S/) @Length(1, 200) notes!: string;
}
