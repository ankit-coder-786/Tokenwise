import { DataSource } from 'typeorm';
import { getDatabaseConfig } from './config/database.config.js';

export default new DataSource(getDatabaseConfig());
