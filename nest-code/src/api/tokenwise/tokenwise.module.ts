// src/api/tokenwise.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dataSourceOptions } from '../../database/data-source.js';
import { TokenwiseController } from './tokenwise.controller.js';
import { TokenwiseService } from './tokenwise.service.js';
import { ImportBatchEntity } from '../../database/entities/import-batch.entity.js';
import { DepartmentChargeEntity } from '../../database/entities/department-charge.entity.js';
import { ExclusionEntity } from '../../database/entities/exclusion.entity.js';
import { MonthReportEntity } from '../../database/entities/month-report.entity.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => dataSourceOptions,
    }),
    TypeOrmModule.forFeature([
      ImportBatchEntity,
      DepartmentChargeEntity,
      ExclusionEntity,
      MonthReportEntity,
    ]),
  ],
  controllers: [TokenwiseController],
  providers: [TokenwiseService],
})
export class TokenwiseModule {}