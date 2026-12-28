// One definition of "looks like a secret", shared by the credential guard, the pre-commit scan and their tests.

/** A path or command word that names an env file, key file or credential store. `.env.example` is not one. */
export const SECRET_FILE =
  /(^|[\s/'"=])(\.env(\.(?!(example|sample|template)\b)[\w.-]+)?|[\w.-]*credentials[\w.-]*\.json|[\w.-]+\.(pem|p12|pfx|key)|id_(rsa|ed25519|ecdsa)|\.npmrc|\.netrc|\.pgpass)(?=$|[\s'";|&)])/;

const PRIVATE_KEY = new RegExp(`-----BEGIN [A-Z ]*PRIVATE ${'KEY'}-----`);

/** Values shaped like live credentials. Local-only database URLs are allowed. */
export const SECRET_VALUES = [
  ['an API key', /\b(sk|rk)-[A-Za-z0-9_-]{20,}/],
  ['a GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['a Slack token', /\bxox[abprs]-[\w-]{20,}/],
  ['an AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['a Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['a private key', PRIVATE_KEY],
  [
    'a database URL with a password',
    /\b(postgres(ql)?|rediss?):\/\/[^:\s/@]*:[^@\s]{6,}@(?!(?:localhost|127\.0\.0\.1|postgres|redis|db)(?=[:/\s'"]|$)|\$|<)/,
  ],
];

/** @returns {string | undefined} what kind of secret the text appears to hold */
export const findSecretValue = (text) => SECRET_VALUES.find(([, pattern]) => pattern.test(text))?.[0];
