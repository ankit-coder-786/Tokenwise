import {
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { TokenwiseService } from './tokenwise.service.js';

@Controller('api')
export class TokenwiseController {
  constructor(private readonly service: TokenwiseService) {}

  @Post('imports')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'usage_events', maxCount: 1 },
      { name: 'price_sheet', maxCount: 1 },
      { name: 'model_aliases', maxCount: 1 },
      { name: 'departments', maxCount: 1 },
      { name: 'projects', maxCount: 1 },
      { name: 'user_department_history', maxCount: 1 },
      { name: 'users', maxCount: 1 },
    ]),
  )
  importFiles(
    @UploadedFiles() files: Record<string, Express.Multer.File[]>,
    @Query('billing_month') billingMonth?: string,
  ) {
    return this.service.importFiles(files ?? {}, billingMonth);
  }

  @Get('departments')
  getDepartments(@Query('billing_month') billingMonth?: string) {
    return this.service.getDepartments(billingMonth);
  }

  @Get('departments/:code')
  getDepartment(
    @Param('code') code: string,
    @Query('billing_month') billingMonth?: string,
  ) {
    return this.service.getDepartmentDetail(code, billingMonth);
  }

  @Get('exclusions')
  getExclusions(@Query('billing_month') billingMonth?: string) {
    return this.service.getExclusions(billingMonth);
  }

  @Get('prices')
  getPrices(@Query('billing_month') billingMonth?: string) {
    return this.service.getPrices(billingMonth);
  }

  @Get('summary')
  getSummary(@Query('billing_month') billingMonth?: string) {
    return this.service.getSummary(billingMonth);
  }

  @Get('exports/chargeback.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="chargeback.csv"')
  async exportChargebackCsv(
    @Query('billing_month') billingMonth: string | undefined,
    @Res() res: Response,
  ) {
    const csv = await this.service.getChargebackCsv(billingMonth);
    res.status(200).send(csv);
  }
}