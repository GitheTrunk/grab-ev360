import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { AuthService } from '../auth/auth.service.js';
import {
  CreateDealerDto,
  EnergyDto,
  EvPatchDto,
  ProductDto,
  ProductPatchDto,
  ReportQuery,
  TestProductDto,
  UpdateUserDto,
} from './admin.dto.js';
import { AdminService } from './admin.service.js';
import { ReportService } from './report.service.js';

@Role('admin')
@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(
    @Inject(Ev360Service) private readonly journey: Ev360Service,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(ReportService) private readonly reports: ReportService,
  ) {}

  @Get()
  @View('AdminView')
  view() {
    return this.journey.adminView();
  }

  @Get('me')
  @View('AdminAccount')
  me(@Actor() actor: string) {
    return this.auth.adminAccount(actor);
  }

  @Get('report')
  @View('AdminReport')
  report(@Query() query: ReportQuery) {
    return this.reports.report(query);
  }

  @Patch('energy')
  @View('AdminView')
  energy(@Body() body: EnergyDto) {
    return this.journey.setEnergy(body);
  }

  @Post('products/test')
  @HttpCode(200)
  @View('ProductTest')
  test(@Body() { product, sample }: TestProductDto) {
    return this.journey.testProduct({ ...product }, sample);
  }

  @Get('products/:id/versions')
  @ApiOkResponse({ schema: { type: 'array', items: { $ref: '#/components/schemas/ProductVersion' } } })
  versions(@Param('id') id: string) {
    return this.journey.productVersions(id);
  }

  @Post('products/:id/archive')
  @HttpCode(200)
  @View('AdminView')
  archive(@Param('id') id: string) {
    return this.journey.archiveProduct(id, true);
  }

  @Post('products/:id/restore')
  @HttpCode(200)
  @View('AdminView')
  restore(@Param('id') id: string) {
    return this.journey.archiveProduct(id, false);
  }

  @Post('products')
  @HttpCode(200)
  @View('AdminView')
  addProduct(@Body() body: ProductDto) {
    return this.journey.addProduct({ ...body });
  }

  @Post('dealers')
  @HttpCode(200)
  @View('CreatedDealer')
  createDealer(@Actor() actor: string, @Body() input: CreateDealerDto) {
    return this.admin.createDealer(actor, input);
  }

  @Patch('users/:id')
  @View('AdminView')
  updateUser(@Actor() actor: string, @Param('id') id: string, @Body() input: UpdateUserDto) {
    return this.admin.updateUser(actor, id, input);
  }

  @Post('dealers/:id/enable')
  @HttpCode(200)
  @View('AdminView')
  enable(@Param('id') id: string) {
    return this.journey.blockDealer(id, true);
  }

  @Patch('products/:id')
  @View('AdminView')
  editProduct(@Param('id') id: string, @Body() body: ProductPatchDto) {
    return this.journey.editProduct(id, { ...body });
  }

  @Patch('evs/:id')
  @View('AdminView')
  editEv(@Param('id') id: string, @Body() body: EvPatchDto) {
    return this.journey.editEv(id, { ...body });
  }

  @Post('dealers/:id/password')
  @HttpCode(200)
  @ApiOkResponse({
    description: 'Rotate the isolated demo password. Display the password only once.',
    schema: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        password: { type: 'string' },
        admin: { $ref: '#/components/schemas/AdminView' },
      },
    },
  })
  password(@Param('id') id: string) {
    this.auth.requireDemo();
    return this.journey.newDealerPassword(id);
  }

  @Post('dealers/:id/block')
  @HttpCode(200)
  @View('AdminView')
  block(@Param('id') id: string) {
    return this.journey.blockDealer(id);
  }
}
