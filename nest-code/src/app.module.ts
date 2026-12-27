import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { dataSourceOptions } from './database/data-source.js';
import {TypeOrmModule} from '@nestjs/typeorm'
import { TokenwiseModule } from './api/tokenwise/tokenwise.module.js';

@Module({
  imports: [TypeOrmModule.forRoot(dataSourceOptions), TokenwiseModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
