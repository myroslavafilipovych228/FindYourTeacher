const { Client } = require('ldapts');
const env = require('../config/env');
const { AppError } = require('../middlewares/errorHandler');

async function authenticateAndFetchUser(uid, password) {
  if (!uid || !password) {
    throw new AppError(400, 'Login (uid) and password are required');
  }

  const userDn = `uid=${uid},${env.ldap.peopleOu},${env.ldap.baseDn}`;
  const userClient = new Client({ url: env.ldap.url });

  try {
    await userClient.bind(userDn, password);
  } catch (err) {
    throw new AppError(401, 'Invalid LDAP credentials');
  } finally {
    await userClient.unbind().catch(() => {});
  }

  const adminClient = new Client({ url: env.ldap.url });
  try {
    await adminClient.bind(env.ldap.bindDn, env.ldap.bindPassword);

    const { searchEntries: userEntries } = await adminClient.search(userDn, {
      scope: 'base',
      attributes: ['uid', 'cn', 'mail'],
    });

    if (!userEntries.length) {
      throw new AppError(404, 'User entry not found in LDAP');
    }

    const userEntry = userEntries[0];

    const { searchEntries: groupEntries } = await adminClient.search(
      `${env.ldap.groupsOu},${env.ldap.baseDn}`,
      {
        scope: 'sub',
        filter: `(member=${userDn})`,
        attributes: ['cn'],
      }
    );

    const groups = groupEntries.map((g) => g.cn).filter(Boolean);

    return {
      uid: userEntry.uid || uid,
      fullName: userEntry.cn || uid,
      email: userEntry.mail || `${uid}@lnu.edu.ua`,
      groups,
    };
  } finally {
    await adminClient.unbind().catch(() => {});
  }
}

module.exports = {
  authenticateAndFetchUser,
};