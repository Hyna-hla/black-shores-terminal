'use strict';

const { sanitizeBackupPayload } = require('../vendor/community-core.js');

/**
 * Recursively strip all sensitive tokens/cookies/keys/vault entries before writing any local backup.
 */
function exportSanitizedBackup(payload) {
  return sanitizeBackupPayload(payload);
}

module.exports = { exportSanitizedBackup };
