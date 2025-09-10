import { hashPassword } from './auth';
import { storage } from './storage';

async function seed() {
  try {
    console.log('🌱 Seeding database with demo data...');

    const existingUser = await storage.getUserByUsername('admin');
    if (existingUser) {
      console.log('✅ Demo user already exists');
      return;
    }

    const hashedPassword = await hashPassword('password123');
    const user = await storage.createUser({
      username: 'admin',
      email: 'admin@secureline.com',
      password: hashedPassword
    });

    console.log(`✅ Created demo user: ${user.username} (ID: ${user.id})`);
    console.log('🔑 Login credentials:');
    console.log('   Username: admin');
    console.log('   Password: password123');

    console.log('🌱 Database seeding completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seed().then(() => {
    console.log('✨ Seeding finished');
    process.exit(0);
  }).catch((error) => {
    console.error('💥 Seeding failed:', error);
    process.exit(1);
  });
}

export { seed };
