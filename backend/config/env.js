import dotenv from 'dotenv';

dotenv.config();

export const isProduction = process.env.NODE_ENV === 'production';

const isLocal = (host) => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);

// Everything that must be right before the API may run in production. The
// development defaults are public in the repository, so they are refused here.
// Messages name the setting and never print its value.
export function productionProblems(env) {
  const problems = [];

  for (const name of ['JWT_SECRET', 'SESSION_SECRET']) {
    if ((env[name] || '').length < 32) problems.push(`${name} must be set to a random value of at least 32 characters.`);
  }

  try {
    const url = new URL(env.FRONTEND_ORIGIN);
    if (url.protocol !== 'https:' || isLocal(url.hostname)) throw new Error();
  } catch {
    problems.push('FRONTEND_ORIGIN must be the public https address of the frontend.');
  }

  if (!env.DATABASE_URL && !(env.DB_HOST && env.DB_NAME && env.DB_USER)) {
    problems.push('Set DATABASE_URL, or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.');
  }

  for (const provider of ['GOOGLE', 'GITHUB']) {
    if (env[`${provider}_CLIENT_ID`] && !/^https:\/\//.test(env[`${provider}_CALLBACK_URL`] || '')) {
      problems.push(`${provider}_CALLBACK_URL must be the public https callback address.`);
    }
  }

  return problems;
}

// "https://site.app/" and "https://site.app" are the same site, but browsers send the second.
export function normalizeOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return value;
  }
}
