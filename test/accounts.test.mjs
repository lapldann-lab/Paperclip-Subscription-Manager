import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, symlink, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initAccount, checkAccount, listAccounts, paperclipEnv, codexEnv, validateId } from '../src/accounts.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'paperclip-test-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  return root;
}

test('IDs cannot escape the root', () => {
  for (const id of ['../secret','/tmp','a/b','A','a b','']) assert.throws(() => validateId(id));
  assert.equal(validateId('business-01'),'business-01');
});

test('two profiles have distinct homes and stable config', async t => {
  const root = await fixture(t);
  const a = await initAccount(root,'business');
  const b = await initAccount(root,'private');
  assert.notEqual(a,b);
  assert.equal(await initAccount(root,'business'),a);
  assert.deepEqual(await paperclipEnv(root,'business'),{CODEX_HOME:a,CODEX_SQLITE_HOME:a});
  assert.deepEqual((await listAccounts(root)).map(x=>x.id),['business','private']);
});

test('rejects symlink profile and insecure directory', async t => {
  const root = await fixture(t);
  const home = await initAccount(root,'one');
  await symlink(join(root,'accounts','one'),join(root,'accounts','alias'));
  await assert.rejects(checkAccount(root,'alias'));
  await chmod(home,0o755);
  await assert.rejects(checkAccount(root,'one'));
});

test('rejects credential file or changed config', async t => {
  const root = await fixture(t);
  const home = await initAccount(root,'one');
  await writeFile(join(home,'auth.json'),'{}');
  await assert.rejects(checkAccount(root,'one'),/Unexpected auth.json/);
  await rm(join(home,'auth.json'));
  await writeFile(join(home,'config.toml'),'changed');
  await assert.rejects(checkAccount(root,'one'),/config changed/);
});

test('environment excludes inherited credentials and state paths', () => {
  assert.deepEqual(codexEnv('/safe',{PATH:'/bin',OPENAI_API_KEY:'fake',CODEX_HOME:'/other',CODEX_SQLITE_HOME:'/other',CODEX_ACCESS_TOKEN:'fake',OPENAI_BASE_URL:'https://example.invalid'}),{PATH:'/bin',CODEX_HOME:'/safe',CODEX_SQLITE_HOME:'/safe'});
});
