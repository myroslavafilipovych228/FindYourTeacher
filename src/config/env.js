require('dotenv').config({ quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: required('DATABASE_URL'),
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  },
  ldap: {
    url: required('LDAP_URL'),
    baseDn: required('LDAP_BASE_DN'),
    bindDn: required('LDAP_BIND_DN'),
    bindPassword: required('LDAP_BIND_PASSWORD'),
    peopleOu: process.env.LDAP_PEOPLE_OU || 'ou=people',
    groupsOu: process.env.LDAP_GROUPS_OU || 'ou=groups',
  },
};