import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'resolvecore.db');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  migrateSchema(db);
  _db = db;
  return db;
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

function addColumnIfMissing(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  if (!hasColumn(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      employee_id TEXT,
      display_role TEXT,
      avatar_data_url TEXT,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS incident_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS runbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES incident_categories(id),
      purpose TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      required_permissions TEXT NOT NULL,
      autonomous_allowed INTEGER NOT NULL DEFAULT 1,
      steps_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL,
      impact TEXT,
      attachment_name TEXT,
      attachment_type TEXT,
      category_id INTEGER REFERENCES incident_categories(id),
      subcategory TEXT,
      severity TEXT,
      assigned_runbook_id INTEGER REFERENCES runbooks(id),
      status TEXT NOT NULL DEFAULT 'Submitted',
      resolution_method TEXT,
      ai_summary TEXT,
      resolution_summary TEXT,
      escalation_reason TEXT,
      actions_attempted_json TEXT,
      actions_executed_json TEXT,
      assigned_admin_id INTEGER REFERENCES users(id),
      admin_notes TEXT,
      demo_simulated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      resolved_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_incidents_reporter ON incidents(reporter_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
    CREATE INDEX IF NOT EXISTS idx_incidents_created ON incidents(created_at);

    CREATE TABLE IF NOT EXISTS ticket_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS ai_investigations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL UNIQUE REFERENCES incidents(id) ON DELETE CASCADE,
      subcategory TEXT,
      detected_cause TEXT NOT NULL,
      runbook_rationale TEXT NOT NULL,
      confidence_score REAL NOT NULL,
      risk_assessment TEXT NOT NULL,
      recommended_next_step TEXT NOT NULL,
      troubleshooting_steps_json TEXT,
      why_not_resolved TEXT,
      human_action_required TEXT,
      model_used TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS execution_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
      step_index INTEGER NOT NULL,
      step_name TEXT NOT NULL,
      command_summary TEXT NOT NULL,
      status TEXT NOT NULL,
      output TEXT NOT NULL,
      executed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS verification_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL UNIQUE REFERENCES incidents(id) ON DELETE CASCADE,
      expected_outcome TEXT NOT NULL,
      actual_result TEXT NOT NULL,
      evidence TEXT NOT NULL,
      passed INTEGER NOT NULL,
      verified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS escalations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_id INTEGER NOT NULL UNIQUE REFERENCES incidents(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      attempted_actions_json TEXT NOT NULL,
      recommended_next_step TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      assigned_to INTEGER REFERENCES users(id),
      resolved_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      target_role TEXT,
      incident_id INTEGER REFERENCES incidents(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id),
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);
}

function migrateSchema(db: DatabaseSync): void {
  addColumnIfMissing(db, 'users', 'display_role', 'TEXT');
  addColumnIfMissing(db, 'users', 'avatar_data_url', 'TEXT');

  addColumnIfMissing(db, 'incidents', 'subcategory', 'TEXT');
  addColumnIfMissing(db, 'incidents', 'resolution_method', 'TEXT');
  addColumnIfMissing(db, 'incidents', 'actions_attempted_json', 'TEXT');
  addColumnIfMissing(db, 'incidents', 'actions_executed_json', 'TEXT');

  addColumnIfMissing(db, 'ai_investigations', 'subcategory', 'TEXT');
  addColumnIfMissing(db, 'ai_investigations', 'troubleshooting_steps_json', 'TEXT');
  addColumnIfMissing(db, 'ai_investigations', 'why_not_resolved', 'TEXT');
  addColumnIfMissing(db, 'ai_investigations', 'human_action_required', 'TEXT');
}

export function nowIso(): string {
  return new Date().toISOString();
}
