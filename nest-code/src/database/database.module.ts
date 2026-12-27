// src/database/database.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import databaseConfig from './config/database.config.js';
import { ImportBatchEntity } from './entities/import-batch.entity.js';
import { DepartmentChargeEntity } from './entities/department-charge.entity.js';
import { ExclusionEntity } from './entities/exclusion.entity.js';
import { MonthReportEntity } from './entities/month-report.entity.js';

const entities = [
  ImportBatchEntity,
  DepartmentChargeEntity,
  ExclusionEntity,
  MonthReportEntity,
];

@Module({
  imports: [
    ConfigModule.forFeature(databaseConfig),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...configService.getOrThrow('database'),
        autoLoadEntities: true,
      }),
    }),
    TypeOrmModule.forFeature(entities),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
