/**
 * Seed a demo account and project for local development.
 *   npm run seed
 * Safe to re-run: an existing demo user is reused and the demo project's key is rotated, so
 * a working key is always printed (the server only stores key hashes, so it cannot re-show
 * an old one). Phase 3 extends this with sample logs.
 */
import { EnvValidationError, getConfig } from '../src/config/env.js';

const DEMO = { email: 'demo@logsift.local', password: 'demo-password', name: 'Demo User' };
const DEMO_PROJECT = 'demo-service';

async function ensureDemoUser(auth, User) {
  const existing = await User.findOne({ email: DEMO.email }).lean();
  return existing ? auth.login(DEMO) : auth.register(DEMO);
}

async function ensureDemoProject(projects, Project, ownerId) {
  const existing = await Project.findOne({ ownerId, name: DEMO_PROJECT }).lean();
  if (existing) return projects.rotateApiKey(ownerId, String(existing._id));
  return projects.createProject(ownerId, { name: DEMO_PROJECT });
}

async function main() {
  const config = getConfig();
  if (config.nodeEnv === 'production') throw new Error('Refusing to seed a production database');

  const { connectDb, disconnectDb } = await import('../src/config/db.js');
  const auth = await import('../src/modules/auth/auth.service.js');
  const projects = await import('../src/modules/projects/projects.service.js');
  const { User } = await import('../src/modules/auth/user.model.js');
  const { Project } = await import('../src/modules/projects/project.model.js');

  await connectDb(config.mongoUri);
  const { user } = await ensureDemoUser(auth, User);
  const { project, apiKey } = await ensureDemoProject(projects, Project, user.id);
  await disconnectDb();

  // Printed on purpose: this is a local CLI handing the developer their demo credentials,
  // the same way POST /api/projects returns the key once. It is never written to app logs.
  process.stdout.write(
    [
      'Seed complete.',
      `  login:    ${DEMO.email} / ${DEMO.password}`,
      `  project:  ${project.name} (${project.id})`,
      `  API key:  ${apiKey}`,
      '',
    ].join('\n'),
  );
}

main().catch((err) => {
  const message = err instanceof EnvValidationError ? err.message : `Seed failed: ${err.message}`;
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
