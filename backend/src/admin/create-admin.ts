import 'dotenv/config';
import { Admin } from './entities/admin.entity.js';
import { InitialAdminService } from './initial-admin.service.js';
import dataSource from '../database/data-source.js';

async function createInitialAdmin(): Promise<void> {
  const email = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!email || !password) {
    throw new Error('ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD are required');
  }

  await dataSource.initialize();
  try {
    const repository = dataSource.getRepository(Admin);
    const service = new InitialAdminService(repository);
    await service.createInitialAdmin(email, password);
  } finally {
    await dataSource.destroy();
  }
}

createInitialAdmin()
  .then(() => {
    console.log('Initial administrator created.');
  })
  .catch(() => {
    console.error(
      'Unable to create the initial administrator. Check seed settings, database connectivity, and applied migrations.',
    );
    process.exitCode = 1;
  });
