const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'contacts.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS Contact (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phoneNumber TEXT,
    email TEXT,
    linkedId INTEGER REFERENCES Contact(id),
    linkPrecedence TEXT NOT NULL CHECK (linkPrecedence IN ('primary', 'secondary')),
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
    deletedAt TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_contact_email ON Contact(email) WHERE email IS NOT NULL AND deletedAt IS NULL;
  CREATE INDEX IF NOT EXISTS idx_contact_phone ON Contact(phoneNumber) WHERE phoneNumber IS NOT NULL AND deletedAt IS NULL;
  CREATE INDEX IF NOT EXISTS idx_contact_linkedId ON Contact(linkedId) WHERE deletedAt IS NULL;
`);

module.exports = db;
