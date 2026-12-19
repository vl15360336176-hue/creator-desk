// Each company has a separate set of tables and indexes in the existing D1 binding.
// "main" retains the original tables, IDs, foreign keys and encrypted records.
// Only server-owned SQL templates pass through this module. Values are bound afterwards.
const tenantTables = new Set([
  'crm_members', 'crm_projects', 'crm_creators', 'crm_creator_identities', 'crm_links',
  'crm_activities', 'crm_audit', 'crm_provider_connections', 'crm_mailboxes',
  'crm_mail_messages', 'crm_mail_drafts', 'crm_mail_oauth_states',
  'screening_runs', 'screening_candidates', 'screening_events', 'evaluator_aliases', 'evaluator_cache',
]);

export function validWorkspaceId(id) {
  return typeof id === 'string' && (id === 'main' || /^w_[a-f0-9]{32}$/.test(id));
}

function prefixFor(id) {
  if (!validWorkspaceId(id)) throw new TypeError('Invalid workspace ID');
  return id === 'main' ? '' : id + '_';
}

// Rewrite identifier tokens only. This includes quoted table references in partial
// indexes, FK targets, joins, and correlated subqueries. Leave SQL strings intact.
function qualify(sql, prefix, indexes) {
  return sql.replace(/'(?:''|[^'])*'|[a-z_][a-z0-9_]*/gi, token => {
    if (token.startsWith("'")) return token;
    const name = token.toLowerCase();
    if (tenantTables.has(name) || indexes?.has(name)) return prefix + name;
    if (/^(?:crm_|screening_|evaluator_|workspace_|sqlite_|w_[a-f0-9]{32}_)/.test(name)) {
      throw new TypeError('Unclassified workspace identifier');
    }
    return token;
  });
}

export function workspaceDatabase(root, id) {
  const prefix = prefixFor(id);
  return Object.freeze({
    workspaceId: id,
    prepare(sql) { return root.prepare(qualify(sql, prefix)); },
    batch(statements) { return root.batch(statements); },
  });
}

// Derive empty tables from the current migrated schema. Never copy data, triggers,
// views, the workspace directory, or any other company's tables.
export async function newWorkspaceSchema(root, id) {
  const prefix = prefixFor(id);
  if (!prefix) throw new TypeError('The original workspace already exists');
  const { results } = await root.prepare(
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL " +
    "AND (tbl_name GLOB 'crm_*' OR tbl_name GLOB 'screening_*' OR tbl_name GLOB 'evaluator_*') ORDER BY type DESC, name"
  ).all();
  const tables = results.filter(row => row.type === 'table');
  if (tables.length !== tenantTables.size || results.some(row => !tenantTables.has(row.tbl_name))) {
    throw new Error('Workspace schema migration required');
  }
  const indexes = new Set(results.filter(row => row.type === 'index').map(row => row.name));
  return results.map(row => root.prepare(qualify(row.sql, prefix, indexes)));
}

// The directory has no member information. Derive access from each workspace's
// current roster, including pending invites, without maintaining a second ACL.
export async function memberships(root, user) {
  const directory = (await root.prepare(
    "SELECT id,name FROM workspace_directory ORDER BY (id='main') DESC,created_at,id"
  ).all()).results;
  const roles = new Map();
  for (let offset = 0; offset < directory.length; offset += 32) {
    const queries = directory.slice(offset, offset + 32).map(({ id }) => {
      const prefix = prefixFor(id);
      return "SELECT '" + id + "' AS id, role FROM " + prefix + "crm_members " +
        "WHERE email=(SELECT email FROM viewer) AND active=1 AND (user_id IS NULL OR user_id=(SELECT uid FROM viewer))";
    });
    const sql = 'WITH viewer(email,uid) AS (VALUES (?,?)) ' + queries.join(' UNION ALL ');
    const { results } = await root.prepare(sql).bind(user.email.trim().toLowerCase(),user.userId).all();
    for (const row of results) roles.set(row.id,row.role);
  }
  return directory.filter(row => roles.has(row.id)).map(row => ({ ...row, role:roles.get(row.id) }));
}
