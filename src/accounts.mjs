import { mkdir, lstat, writeFile, readdir, readFile } from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';

export const defaultRoot = () => join(homedir(), '.paperclip-subscriptions');
export const config = 'cli_auth_credentials_store = "keyring"\nforced_login_method = "chatgpt"\n';

export function validateId(id) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,47}$/.test(id)) {
    throw new Error('Account ID must be 1–48 lowercase letters, digits or hyphens, starting with a letter.');
  }
  return id;
}

async function privateDir(path, create = false) {
  if (create) {
    try { await mkdir(path, { mode: 0o700 }); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  const stat = await lstat(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid()) {
    throw new Error('Unsafe profile directory; require an owned, non-symlink directory with mode 0700.');
  }
}

export async function accountHome(root, id, create = false) {
  validateId(id);
  if (!isAbsolute(root)) throw new Error('An absolute data directory is required.');
  await privateDir(root, create);
  const accounts = join(root, 'accounts');
  await privateDir(accounts, create);
  const profile = join(accounts, id);
  await privateDir(profile, create);
  const home = join(profile, 'codex-home');
  await privateDir(home, create);
  return home;
}

export async function initAccount(root, id) {
  const home = await accountHome(root, id, true);
  const path = join(home, 'config.toml');
  try { await writeFile(path, config, { flag: 'wx', mode: 0o600 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  await checkAccount(root, id);
  return home;
}

export async function checkAccount(root, id) {
  const home = await accountHome(root, id);
  const path = join(home, 'config.toml');
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== process.getuid() ||
      (stat.mode & 0o077) !== 0 || await readFile(path, 'utf8') !== config) {
    throw new Error('Profile config changed or is unsafe; inspect it locally before use.');
  }
  try {
    await lstat(join(home, 'auth.json'));
    throw new Error('Unexpected auth.json; this profile requires Keychain storage.');
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return home;
}

export async function listAccounts(root) {
  try {
    await privateDir(root);
    await privateDir(join(root, 'accounts'));
  } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const entries = await readdir(join(root, 'accounts'), { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[a-z][a-z0-9-]{0,47}$/.test(entry.name)) continue;
    try {
      await checkAccount(root, entry.name);
      results.push({ id: entry.name, configuration: 'ready' });
    } catch { results.push({ id: entry.name, configuration: 'invalid' }); }
  }
  return results.sort((a,b) => a.id.localeCompare(b.id));
}

export function codexEnv(home, base = process.env) {
  // Permit only ordinary host variables; avoid inherited API/auth/provider overrides.
  const allowed = ['PATH','HOME','USER','LOGNAME','SHELL','TERM','LANG','LC_ALL','LC_CTYPE','TMPDIR','SSH_AUTH_SOCK','XDG_RUNTIME_DIR'];
  const env = Object.fromEntries(allowed.filter(k => typeof base[k] === 'string').map(k => [k,base[k]]));
  return { ...env, CODEX_HOME: home, CODEX_SQLITE_HOME: home };
}

export async function authCommand(root, id, action) {
  if (!['login','status','logout'].includes(action)) throw new Error('Unsupported auth action.');
  const home = await checkAccount(root, id);
  const args = action === 'status' ? ['login','status'] : [action];
  const result = spawnSync('codex', args, {
    cwd: home, env: codexEnv(home), shell: false,
    stdio: action === 'status' ? 'ignore' : 'inherit',
    ...(action === 'status' ? { timeout: 15000 } : {})
  });
  if (result.error || result.signal || result.status === null) throw new Error('Codex invocation failed or was interrupted.');
  return result.status;
}

export async function paperclipEnv(root, id) {
  const home = await checkAccount(root, id);
  return { CODEX_HOME: home, CODEX_SQLITE_HOME: home };
}
