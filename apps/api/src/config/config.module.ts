import { resolve } from 'node:path';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_CONFIG } from '../common/tokens';
import { parseAppConfig } from './env';

/**
 * Repo root anchored to THIS file, never to process.cwd().
 *
 * `npm run <script> -w @restaurant/api` executes with cwd = apps/api, so the
 * previous cwd-relative paths ('.env', 'apps/api/.env') resolved '.env' to
 * apps/api/.env only (and the second path to a non-existent nested file). That
 * file uses empty `VAR=` lines, so all seven required variables looked empty at
 * boot and the populated root .env was never read. __dirname is
 * apps/api/{src,dist}/config in both dev and prod, so four levels up is always
 * the repo root: env loading is now deterministic from any starting directory.
 */
const REPO_ROOT = resolve(__dirname, '../../../..');

/**
 * Absolute env file paths in priority order. @nestjs/config keeps the FIRST
 * definition of a variable, so the populated root .env wins and empty `VAR=`
 * lines in apps/api/.env can never shadow it. Real process.env values (e.g. the
 * Render dashboard) always take precedence over both files. Missing files are
 * skipped by the loader, so production (which injects vars, no .env on disk) is
 * unaffected.
 */
const ENV_FILE_PATHS = [resolve(REPO_ROOT, '.env'), resolve(REPO_ROOT, 'apps/api/.env')];

/**
 * Global config module. The APP_CONFIG factory runs `parseAppConfig` at boot,
 * so a missing variable or a mock payment in production fails fast before the
 * server accepts any request. Tests override APP_CONFIG with a fake.
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ENV_FILE_PATHS,
    }),
  ],
  providers: [{ provide: APP_CONFIG, useFactory: () => parseAppConfig(process.env) }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
