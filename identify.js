const db = require('./db');


 // reslve a contact to its primary (root of the link chain).
 
function getPrimaryId(contactId) {
  let id = contactId;
  let row;
  do {
    row = db.prepare('SELECT id, linkedId FROM Contact WHERE id = ? AND deletedAt IS NULL').get(id);
    if (!row) return null;
    if (row.linkedId == null) return row.id;
    id = row.linkedId;
  } while (true);
}

//Get primary contact by id.
 
function getPrimary(primaryId) {
  return db.prepare(
    'SELECT id, phoneNumber, email, linkedId, linkPrecedence, createdAt, updatedAt FROM Contact WHERE id = ? AND deletedAt IS NULL'
  ).get(primaryId);
}

//eg t all contacts in the same cluster (same primary). 
function getCluster(primaryId) {
  const primary = getPrimary(primaryId);
  if (!primary) return [];
  let ids = new Set([primaryId]);
  let prev = 0;
  while (ids.size !== prev) {
    prev = ids.size;
    const placeholders = [...ids].map(() => '?').join(',');
    const next = db.prepare(
      `SELECT id FROM Contact WHERE linkedId IN (${placeholders}) AND deletedAt IS NULL`
    ).all(...ids);
    next.forEach((r) => ids.add(r.id));
  }
  if (ids.size === 0) return [primary];
  const placeholders = [...ids].map(() => '?').join(',');
  return db.prepare(`
    SELECT id, phoneNumber, email, linkedId, linkPrecedence, createdAt, updatedAt
    FROM Contact WHERE id IN (${placeholders}) AND deletedAt IS NULL
  `).all(...ids);
}

//get all contacts that match email or phone
 
function findMatchingPrimaries(email, phoneNumber) {
  const primaries = new Set();
  if (email != null && email !== '') {
    const byEmail = db.prepare(
      'SELECT id FROM Contact WHERE email = ? AND deletedAt IS NULL'
    ).all(email);
    byEmail.forEach((r) => primaries.add(getPrimaryId(r.id)));
  }
  if (phoneNumber != null && phoneNumber !== '') {
    const byPhone = db.prepare(
      'SELECT id FROM Contact WHERE phoneNumber = ? AND deletedAt IS NULL'
    ).all(String(phoneNumber));
    byPhone.forEach((r) => primaries.add(getPrimaryId(r.id)));
  }
  return [...primaries].filter(Boolean);
}


function getOldestPrimary(primaryIds) {
  if (primaryIds.length === 0) return null;
  if (primaryIds.length === 1) return primaryIds[0];
  const placeholders = primaryIds.map(() => '?').join(',');
  const row = db.prepare(
    `SELECT id FROM Contact WHERE id IN (${placeholders}) ORDER BY createdAt ASC LIMIT 1`
  ).get(...primaryIds);
  return row ? row.id : primaryIds[0];
}


function mergeToPrimary(newerPrimaryId, olderPrimaryId) {
  db.prepare(
    'UPDATE Contact SET linkedId = ?, linkPrecedence = \'secondary\', updatedAt = datetime(\'now\') WHERE id = ?'
  ).run(olderPrimaryId, newerPrimaryId);
}


function requestHasNewInfo(cluster, email, phoneNumber) {
  const phoneStr = phoneNumber != null && phoneNumber !== '' ? String(phoneNumber) : null;
  const hasNewEmail = email != null && email !== '' && !cluster.some((c) => c.email === email);
  const hasNewPhone = phoneStr != null && !cluster.some((c) => c.phoneNumber === phoneStr);
  return hasNewEmail || hasNewPhone;
}

//create a new primary cntact.
 
function createPrimary(email, phoneNumber) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const stmt = db.prepare(`
    INSERT INTO Contact (phoneNumber, email, linkedId, linkPrecedence, createdAt, updatedAt)
    VALUES (?, ?, NULL, 'primary', ?, ?)
  `);
  const result = stmt.run(
    phoneNumber != null ? String(phoneNumber) : null,
    email != null ? String(email) : null,
    now,
    now
  );
  return result.lastInsertRowid;
}

// create a secondary contct linked to primaryId.

function createSecondary(primaryId, email, phoneNumber) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const stmt = db.prepare(`
    INSERT INTO Contact (phoneNumber, email, linkedId, linkPrecedence, createdAt, updatedAt)
    VALUES (?, ?, ?, 'secondary', ?, ?)
  `);
  const result = stmt.run(
    phoneNumber != null ? String(phoneNumber) : null,
    email != null ? String(email) : null,
    primaryId,
    now,
    now
  );
  return result.lastInsertRowid;
}

//respnse for /identify
function buildResponse(primaryId) {
  const cluster = getCluster(primaryId);
  const primary = getPrimary(primaryId);
  if (!primary) {
    return null;
  }

  const emails = [];
  const phones = [];
  const seenEmails = new Set();
  const seenPhones = new Set();

  if (primary.email && !seenEmails.has(primary.email)) {
    emails.push(primary.email);
    seenEmails.add(primary.email);
  }
  if (primary.phoneNumber && !seenPhones.has(primary.phoneNumber)) {
    phones.push(primary.phoneNumber);
    seenPhones.add(primary.phoneNumber);
  }

  const secondaryIds = [];
  for (const c of cluster) {
    if (c.id === primaryId) continue;
    secondaryIds.push(c.id);
    if (c.email && !seenEmails.has(c.email)) {
      emails.push(c.email);
      seenEmails.add(c.email);
    }
    if (c.phoneNumber && !seenPhones.has(c.phoneNumber)) {
      phones.push(c.phoneNumber);
      seenPhones.add(c.phoneNumber);
    }
  }

  return {
    contact: {
      primaryContatctId: primaryId, 
      phoneNumbers: phones,
      secondaryContactIds: secondaryIds,
    },
  };
}


function identify(email, phoneNumber) {
  const hasInput = (email != null && email !== '') || (phoneNumber != null && phoneNumber !== '');
  if (!hasInput) {
    return { error: 'Either email or phoneNumber is required' };
  }

  const primaryIds = findMatchingPrimaries(email, phoneNumber);

  if (primaryIds.length === 0) {
    const newId = createPrimary(email, phoneNumber);
    return buildResponse(newId);
  }

  const primaryId = getOldestPrimary(primaryIds);

  // merge if we had multiple primaries (two clusters), merge newer ones into oldest
  for (const pid of primaryIds) {
    if (pid !== primaryId) {
      mergeToPrimary(pid, primaryId);
    }
  }

  const cluster = getCluster(primaryId);
  const hasNewInfo = requestHasNewInfo(cluster, email, phoneNumber);

  if (hasNewInfo) {
    createSecondary(primaryId, email, phoneNumber);
  }

  return buildResponse(primaryId);
}

module.exports = {
  identify,
  getCluster,
  getPrimaryId,
  buildResponse,
  getPrimary,
};
