import assert from "node:assert/strict";
import { chmod, copyFile, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { MonidCli } from "../server/monid-cli";
import { QuoteService } from "../server/quotes";

test("catalog to receipt through the CLI preserves the approved JSON without executing before approval", {
  skip: process.platform === "win32" && "The CLI fixture uses a POSIX shebang.",
}, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "monid-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const executable = join(root, "monid.mjs");
  await copyFile(new URL("./fixtures/monid-cli.mjs", import.meta.url), executable);
  await chmod(executable, 0o700);

  const monid = new MonidCli(executable);
  const service = new QuoteService(join(root, "quotes"), monid);
  const [tool, other] = await monid.discover("echo");
  assert.equal(tool.endpoint, "/echo");
  assert.equal(tool.health, "stable");
  assert.equal(tool.typicalRunMs, 840);
  assert.equal(tool.offerLabel, "Intro price");
  assert.equal(other.health, undefined);
  const message = 'Paseo: "quoted" text; $(literal)';
  const quote = await service.create({ provider: tool.provider, endpoint: tool.endpoint, input: { body: { message } } });
  assert.deepEqual(quote.estimate, { value: 0.01, currency: "USD" });
  const invocationLog = join(root, "runs.jsonl");
  await assert.rejects(stat(invocationLog), { code: "ENOENT" });

  assert.equal((await service.approve(quote.id)).state, "running");
  const view = await service.read(quote.id);
  assert.equal(view.state, "finished");
  assert.deepEqual(view.receipt.charge, { value: 0.01, currency: "USD" });
  assert.deepEqual(view.receipt.result, { echoed: message });
  assert.equal(await readFile(invocationLog, "utf8"), `${JSON.stringify({ message })}\n`);
});
