const bcrypt = require('bcrypt');
const db = require('./db');

const SALT_ROUNDS = 10;

async function seed() {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (existingUsers.count > 0) {
    console.log('📦 Database already seeded — skipping.');
    return;
  }

  const users = [
    { username: 'organizer', password: 'bourbon2024', role: 'organizer' },
    { username: 'taster1', password: 'taster1pass', role: 'taster' },
    { username: 'taster2', password: 'taster2pass', role: 'taster' },
    { username: 'taster3', password: 'taster3pass', role: 'taster' },
    { username: 'taster4', password: 'taster4pass', role: 'taster' },
    { username: 'taster5', password: 'taster5pass', role: 'taster' },
    { username: 'taster6', password: 'taster6pass', role: 'taster' },
  ];

  const insert = db.prepare(
    'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)'
  );

  for (const user of users) {
    const hash = await bcrypt.hash(user.password, SALT_ROUNDS);
    insert.run(user.username, hash, user.role);
  }

  console.log('\n🥃 ===== BOURBON BLIND TASTING =====');
  console.log('✅ Database seeded successfully!\n');
  console.log('📋 LOGIN CREDENTIALS:');
  console.log('  Organizer:  organizer / bourbon2024');
  for (let i = 1; i <= 6; i++) {
    console.log(`  Taster ${i}:   taster${i} / taster${i}pass`);
  }
  console.log('=====================================\n');
}

module.exports = seed;
