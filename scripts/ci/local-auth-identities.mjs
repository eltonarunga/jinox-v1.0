import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function readEnv(name) {
  const raw = process.env[name];
  if (!raw) return raw;
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

const url = readEnv("API_URL");
const anonKey = readEnv("ANON_KEY");
const serviceRoleKey = readEnv("SERVICE_ROLE_KEY");
assert.ok(url && anonKey && serviceRoleKey, "Local Supabase API_URL, ANON_KEY and SERVICE_ROLE_KEY are required");
assert.match(url, /^https?:\/\//i, "API_URL must be an HTTP or HTTPS URL");

const admin = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const roles = ["owner", "researcher", "reviewer"];
const password = `JinoX-local-${randomUUID()}-Aa9!`;
const created = [];

try {
  for (const role of roles) {
    const email = `${role}-${randomUUID()}@jinox.invalid`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { jinox_ci_role: role, fixture: "synthetic-only" },
    });
    assert.equal(error, null, `Could not create disposable ${role} identity: ${error?.message}`);
    assert.ok(data.user?.id);
    created.push(data.user.id);

    const sessionClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: session, error: signInError } = await sessionClient.auth.signInWithPassword({
      email,
      password,
    });
    assert.equal(signInError, null, `Could not sign in disposable ${role} identity: ${signInError?.message}`);
    assert.ok(session.session?.access_token, `${role} did not receive an access token`);
    assert.equal(session.user.id, data.user.id, `${role} token resolved to a different identity`);
    assert.equal(session.user.user_metadata.jinox_ci_role, role);
  }

  assert.equal(new Set(created).size, roles.length, "Role fixtures must use distinct Auth identities");
  process.stdout.write("PASS: isolated local Auth created and authenticated three distinct synthetic identities. This smoke test validates identity isolation only, not project-role authorization.\n");
} finally {
  for (const userId of created) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) process.stderr.write(`Cleanup warning for disposable identity: ${error.message}\n`);
  }
}
