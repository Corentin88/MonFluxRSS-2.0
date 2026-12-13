import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const random = () => randomBytes(24).toString("hex");
const project = `rss-check-${random().slice(0, 10)}`;
const temporary = mkdtempSync(join(tmpdir(), "monfluxrss-check-"));
const env = {
  ...process.env,
  BACKEND_IMAGE: process.env.BACKEND_IMAGE ?? "monfluxrss-qualification:backend",
  FRONTEND_IMAGE: process.env.FRONTEND_IMAGE ?? "monfluxrss-qualification:frontend",
  EDGE_NETWORK: `${project}-edge`,
  DATABASE_NETWORK: `${project}-db`,
  AUTOMATION_NETWORK: `${project}-automation`,
  JWT_KEYS_DIR: temporary,
  APP_SECRET: random(),
  JWT_PASSPHRASE: random(),
  MARIADB_DATABASE: `rss_${random().slice(0, 12)}`,
  MARIADB_USER: `rss_${random().slice(0, 12)}`,
  MARIADB_PASSWORD: random(),
  MARIADB_ROOT_PASSWORD: random(),
  MONFLUXRSS_HOST: "http://rss.test",
};
const password = random();
const email = `${random()}@example.test`;
const dbName = `${project}-database`;
const proxyName = `${project}-caddy`;
const dbImage = process.env.SMOKE_DB_IMAGE ?? "mariadb:12.3.4";
const caddyImage = process.env.SMOKE_CADDY_IMAGE ?? "caddy:2.11.9-alpine";
env.DATABASE_URL = `mysql://${env.MARIADB_USER}:${env.MARIADB_PASSWORD}@${dbName}:3306/${env.MARIADB_DATABASE}?serverVersion=12.3.4-MariaDB&charset=utf8mb4`;

const networks = [];
const containers = [];
const n8nProjects = [];
const overlay = join(temporary, "fixture.yaml");
const composeArgs = ["compose", "-p", project, "-f", "compose.prod.yaml", "-f", overlay];
let composeStarted = false;
let lockProcess;

function docker(args, { input, allowFailure = false, binary = false, sensitive = false } = {}) {
  const result = spawnSync("docker", args, { env, input, encoding: binary ? null : "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (!allowFailure && result.status !== 0) {
    const secrets = [email, password, env.APP_SECRET, env.JWT_PASSPHRASE, env.MARIADB_ROOT_PASSWORD, env.MARIADB_USER, env.MARIADB_PASSWORD, env.MARIADB_DATABASE, env.DATABASE_URL];
    let diagnostics = sensitive ? "" : (result.stderr || result.stdout || result.error?.message || "").toString().slice(-5000);
    for (const secret of secrets) diagnostics = diagnostics.replaceAll(secret, "[masqué]");
    throw new Error(`Échec Docker (${args[0]}, code ${result.status})\n${diagnostics}`);
  }
  return result;
}

const compose = (args, options) => docker([...composeArgs, ...args], options);
const n8nArgs = (name) => ["compose", "-p", name, "-f", "deploy/n8n/compose.yaml"];
const n8n = (name, args, options) => docker([...n8nArgs(name), ...args], options);
const sqlArgs = ["exec", "-i", dbName, "sh", "-ec",
  'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot --batch --skip-column-names "$MARIADB_DATABASE"'];
const sql = (input) => docker(sqlArgs, { input }).stdout.trim();

async function eventually(fn, label) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await fn()) return;
    await delay(1000);
  }
  throw new Error(`Délai dépassé pour ${label}.`);
}

function mount(source, target) {
  return `type=bind,source=${source},target=${target},readonly`;
}

try {
  if (process.env.GITHUB_ACTIONS === "true") {
    for (const secret of [email, password, env.APP_SECRET, env.JWT_PASSPHRASE, env.MARIADB_ROOT_PASSWORD, env.MARIADB_USER, env.MARIADB_PASSWORD, env.MARIADB_DATABASE, env.DATABASE_URL]) {
      process.stdout.write(`::add-mask::${secret}\n`);
    }
  }
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase: env.JWT_PASSPHRASE },
  });
  for (const [file, value] of [["private.pem", keys.privateKey], ["public.pem", keys.publicKey]]) {
    writeFileSync(join(temporary, file), value, { mode: 0o644 });
  }
  // Le répertoire est jetable. Le montage en lecture seule doit être accessible à www-data.
  chmodSync(temporary, 0o711);
  const fixtureConfig = join(temporary, "qualification.yaml");
  writeFileSync(fixtureConfig, `services:
    App\\Service\\RssHttpClient:
        arguments:
            $client: '@qualification.http'
    qualification.http:
        class: Symfony\\Component\\HttpClient\\MockHttpClient
        factory: ['App\\Service\\QualificationTransport', create]
`);
  writeFileSync(overlay, JSON.stringify({
    services: {
      backend: {
        volumes: [
          { type: "bind", source: fixtureConfig, target: "/app/config/services_prod.yaml", read_only: true },
          { type: "bind", source: resolve("backend/tests/Support/QualificationTransport.php"), target: "/app/src/Service/QualificationTransport.php", read_only: true },
          { type: "bind", source: resolve("backend/tests/Support/RssDns.php"), target: "/qualification/rss-dns.php", read_only: true },
        ],
      },
    },
  }));
  for (const network of [env.EDGE_NETWORK, env.DATABASE_NETWORK, env.AUTOMATION_NETWORK]) {
    docker(["network", "create", ...(network === env.EDGE_NETWORK ? [] : ["--internal"]), network]);
    networks.push(network);
  }
  docker(["run", "--rm", "-d", "--name", dbName, "--network", env.DATABASE_NETWORK,
    ...["MARIADB_DATABASE", "MARIADB_USER", "MARIADB_PASSWORD", "MARIADB_ROOT_PASSWORD"].flatMap((key) => ["-e", key]),
    dbImage]);
  containers.push(dbName);
  await eventually(() => docker(["exec", dbName, "healthcheck.sh", "--connect", "--innodb_initialized"], { allowFailure: true }).status === 0, "MariaDB");

  if (process.env.SMOKE_PHPUNIT === "1") {
    env.RSS_LENGTH_DB_TEST = "1";
    docker(["run", "--rm", "--network", env.DATABASE_NETWORK, "--entrypoint", "php",
      "-e", "APP_DEBUG=0", "-e", "DATABASE_URL", "-e", "RSS_LENGTH_DB_TEST",
      ...["vendor", "tests", "phpunit.dist.xml"].flatMap((file) => ["--mount", mount(resolve("backend", file), `/app/${file}`)]),
      env.BACKEND_IMAGE, "vendor/bin/phpunit", "--do-not-cache-result"]);
    console.log("Suite PHPUnit complète validée, y compris le test MariaDB des URL longues.");
  }

  composeStarted = true;
  compose(["config", "--quiet"]);
  compose(["run", "--rm", "-T", "backend", "php", "bin/console", "doctrine:migrations:migrate", "--no-interaction"]);
  const validation = compose(["run", "--rm", "-T", "backend", "php", "bin/console", "doctrine:schema:validate"], { allowFailure: true });
  if (validation.status !== 0) {
    const diff = compose(["run", "--rm", "-T", "backend", "php", "bin/console", "doctrine:schema:update", "--dump-sql"]);
    throw new Error(`Écart du schéma Doctrine après migrations.\n${diff.stdout.trim()}`);
  }
  compose(["run", "--rm", "-T", "backend", "php", "bin/console", "app:create-admin"], { input: `${email}\n${password}\n` });
  compose(["up", "-d", "--wait", "--wait-timeout", "120"]);
  console.log("Migrations et schéma Doctrine validés. Les deux images sont prêtes.");

  docker(["run", "--rm", "-d", "--name", proxyName, "--network", env.EDGE_NETWORK,
    "-p", "127.0.0.1::80", "-e", "MONFLUXRSS_HOST",
    "--mount", mount(resolve("deploy/Caddyfile"), "/etc/caddy/Caddyfile"), caddyImage]);
  containers.push(proxyName);
  const port = docker(["port", proxyName, "80/tcp"]).stdout.trim().split(":").at(-1);
  const request = (path, { method = "GET", token, body, origin, accept = "application/json" } = {}) => new Promise((resolveResponse, reject) => {
    const req = httpRequest({ hostname: "127.0.0.1", port, path, method,
      headers: {
        Host: "rss.test",
        Accept: accept,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
      signal: AbortSignal.timeout(20000),
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => resolveResponse(new Response(Buffer.concat(chunks), {
        status: response.statusCode,
        headers: response.headers,
      })));
    });
    req.on("error", reject);
    req.end(body && JSON.stringify(body));
  });
  await eventually(async () => {
    try { return (await request("/")).ok; } catch { return false; }
  }, "Caddy");
  assert.equal((await request("/")).headers.get("x-content-type-options"), "nosniff");
  assert.equal((await request("/bundles/apiplatform/swagger-ui/swagger-ui.css")).status, 200);
  assert.equal((await request("/api/update-articles", { method: "POST" })).status, 401);
  const crossOrigin = await request("/api/articles", { origin: "https://foreign.example.test" });
  assert.equal(crossOrigin.headers.get("access-control-allow-origin"), null);
  const login = await request("/api/login", { method: "POST", body: { email, password } });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  assert.ok(token);
  if (process.env.GITHUB_ACTIONS === "true") process.stdout.write(`::add-mask::${token}\n`);
  assert.equal((await request("/api/admin/rss-sync", { token })).status, 200);
  const invalidSource = await request("/api/feed_sources", { method: "POST", token,
    body: { name: "Qualification", type: "veille techno", url: "ftp://example.test/rss" } });
  assert.equal(invalidSource.status, 422);
  const source = await request("/api/feed_sources", { method: "POST", token,
    body: { name: "Qualification", type: "veille techno", url: "https://rss-fixture.invalid/qualification" } });
  assert.equal(source.status, 201);

  const lockSql = "SHA2(CONCAT('monfluxrss:refresh:', DATABASE()), 256)";
  lockProcess = spawn("docker", sqlArgs, { env, stdio: ["pipe", "ignore", "ignore"] });
  lockProcess.stdin.end(`SELECT GET_LOCK(${lockSql}, 0); SELECT SLEEP(60);\n`);
  await eventually(() => sql(`SELECT IS_USED_LOCK(${lockSql}) IS NOT NULL;`) === "1", "verrou MariaDB");
  assert.equal((await request("/api/update-articles", { method: "POST", token })).status, 409);
  const owner = sql(`SELECT IS_USED_LOCK(${lockSql});`);
  assert.match(owner, /^\d+$/);
  sql(`KILL ${owner};`);

  for (const expected of [1, 0]) {
    const refresh = await request("/api/update-articles", { method: "POST", token });
    assert.equal(refresh.status, 200);
    const result = await refresh.json();
    if (result.status !== "success") {
      const state = await (await request("/api/admin/rss-sync", { token })).json();
      throw new Error(`La fixture RSS a échoué. ${state.sourceErrors.map(({ reason }) => reason).join(" ")}`);
    }
    assert.equal(result.failedSources, 0);
    assert.match(result.message, new RegExp(`^${expected} `));
  }
  const articles = await request("/api/articles");
  assert.equal(articles.status, 200);
  assert.match(await articles.text(), /Article de qualification/);
  assert.equal(sql("SELECT COUNT(*) FROM article;"), "1");
  for (const [path, titles] of [
    ["/api/articles?q=Fixture&feedSource.type=veille+techno", ["Article de qualification"]],
    ["/api/articles?q=absent", []],
    ["/api/articles?feedSource.type=cuisine", []],
    ["/api/feed_sources?type=veille+techno", ["Qualification"]],
    ["/api/feed_sources?type=cuisine", []],
  ]) {
    const response = await request(path, { accept: "application/ld+json" });
    assert.equal(response.status, 200, path);
    const data = await response.json();
    const members = data.member ?? data["hydra:member"];
    assert.deepEqual(members.map((item) => item.title ?? item.name), titles, path);
  }
  console.log("Caddy, JWT, CORS, import RSS, verrou concurrent et idempotence validés.");
  console.log("Collections JSON-LD, recherche d’articles et filtres de catégories validés.");

  const dump = docker(["exec", dbName, "sh", "-ec",
    'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot --single-transaction "$MARIADB_DATABASE"']).stdout;
  sql("CREATE DATABASE restore_check;");
  docker(["exec", "-i", dbName, "sh", "-ec",
    'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot restore_check'], { input: dump });
  assert.equal(sql("SELECT COUNT(*) FROM restore_check.article;"), "1");
  const migrationCount = readdirSync("backend/migrations").filter((file) => /^Version\d+\.php$/.test(file)).length;
  assert.equal(sql("SELECT COUNT(*) FROM restore_check.doctrine_migration_versions;"), String(migrationCount));
  console.log("Sauvegarde SQL restaurée dans un schéma fictif distinct.");

  if (process.env.SMOKE_N8N_IMAGE) {
    env.N8N_IMAGE = process.env.SMOKE_N8N_IMAGE;
    env.N8N_ADMIN_PORT = "0";
    env.N8N_ENCRYPTION_KEY_PATH = join(temporary, "n8n-key");
    const encryptionKey = random();
    if (process.env.GITHUB_ACTIONS === "true") process.stdout.write(`::add-mask::${encryptionKey}\n`);
    writeFileSync(env.N8N_ENCRYPTION_KEY_PATH, encryptionKey, { mode: 0o644 });

    const workflow = JSON.parse(readFileSync("deploy/n8n/monfluxrss.workflow.json", "utf8"));
    workflow.id = random().slice(0, 16);
    const credentialId = random().slice(0, 16);
    const credentialName = "Qualification RSS";
    workflow.nodes.find((node) => node.name === "Connexion administrateur").credentials = {
      httpCustomAuth: { id: credentialId, name: credentialName },
    };
    const workflowFile = join(temporary, "workflow.json");
    const credentialFile = join(temporary, "credential.json");
    writeFileSync(workflowFile, JSON.stringify([workflow]));
    writeFileSync(credentialFile, JSON.stringify([{
      id: credentialId, name: credentialName, type: "httpCustomAuth",
      data: { json: JSON.stringify({ body: { email, password } }) },
    }]), { mode: 0o644 });

    const instance = `${project}-n8n`;
    const restored = `${project}-n8n-restored`;
    n8nProjects.push(instance);
    n8n(instance, ["run", "--rm", "-T", "--volume", `${credentialFile}:/qualification.json:ro`,
      "n8n", "import:credentials", "--input=/qualification.json"], { sensitive: true });
    n8n(instance, ["run", "--rm", "-T", "--volume", `${workflowFile}:/qualification.json:ro`,
      "n8n", "import:workflow", "--input=/qualification.json"]);
    n8n(instance, ["up", "-d", "--wait", "--wait-timeout", "120"]);

    const execute = (name) => {
      const { stdout } = n8n(name, ["run", "--rm", "-T", "n8n", "execute", `--id=${workflow.id}`, "--rawOutput"], { sensitive: true });
      assert.ok(stdout.includes("0 nouveaux articles ajoutés."), "La synthèse n8n doit confirmer le second import.");
    };
    execute(instance);
    n8n(instance, ["stop"]);
    const backup = n8n(instance, ["run", "--rm", "-T", "--entrypoint", "tar", "n8n",
      "-czf", "-", "-C", "/home/node/.n8n", "."], { binary: true }).stdout;
    assert.ok(backup.length > 1024);
    n8nProjects.push(restored);
    n8n(restored, ["run", "--rm", "-T", "--entrypoint", "tar", "n8n",
      "-xzf", "-", "-C", "/home/node/.n8n"], { input: backup, binary: true });
    execute(restored);
    console.log("Workflow n8n exécuté et rejoué après restauration du volume SQLite et du credential chiffré.");
  }

  sql("UPDATE user SET roles = '[]';");
  assert.equal((await request("/api/update-articles", { method: "POST", token })).status, 403);
  let throttled = false;
  for (let attempt = 0; attempt < 7; attempt++) {
    const response = await request("/api/login", { method: "POST", body: { email, password: random() } });
    const result = await response.text();
    assert.ok(response.status === 401 || response.status === 429);
    if (response.status === 429 || /too many|trop de/i.test(result)) {
      throttled = true;
      break;
    }
  }
  assert.ok(throttled, "La limitation de connexion doit s'appliquer après plusieurs échecs.");
  console.log("Rôle administrateur et limitation de connexion validés.");
} finally {
  lockProcess?.kill();
  let cleanupFailed = false;
  const clean = (args) => {
    const result = docker(args, { allowFailure: true });
    if (result.status !== 0) {
      cleanupFailed = true;
      console.error(`Nettoyage à vérifier pour ${project} (${args[0]}).`);
    }
  };
  for (const name of n8nProjects.reverse()) clean([...n8nArgs(name), "down", "--volumes", "--remove-orphans"]);
  if (composeStarted) clean([...composeArgs, "down", "--volumes", "--remove-orphans"]);
  for (const container of containers.reverse()) clean(["stop", "-t", "5", container]);
  for (const network of networks.reverse()) clean(["network", "rm", network]);
  rmSync(temporary, { recursive: true, force: true });
  if (cleanupFailed) process.exitCode = 1;
}
