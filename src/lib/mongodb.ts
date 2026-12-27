import { MongoClient, type Collection, type Db, type Document, type Filter } from "mongodb";

const globalMongo = globalThis as typeof globalThis & { __mongoClient?: MongoClient; __mongoReady?: Promise<Db> };

/** Collections whose name differs from the table name used in the API routes. */
const COLLECTION_NAMES: Record<string, string> = {
  admin_roles: "roles",
  admin_permissions: "permissions",
  admin_role_permissions: "rolePermissions",
  admin_user_roles: "userRoles",
  admin_audit_logs: "auditLogs",
};

/** Indexes are created by scripts/indexes.mjs, not here, so a cold start only has to connect. */
async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required");
  globalMongo.__mongoClient ??= new MongoClient(uri, { maxPoolSize: 10, minPoolSize: 0, maxIdleTimeMS: 30_000 });
  await globalMongo.__mongoClient.connect();
  return globalMongo.__mongoClient.db(process.env.MONGODB_DB || "sankalpdham");
}

/** One shared connection. A failed first attempt is forgotten, so the next request tries again. */
export function getDb(): Promise<Db> {
  globalMongo.__mongoReady ??= connect().catch((error) => {
    globalMongo.__mongoReady = undefined;
    throw error;
  });
  return globalMongo.__mongoReady;
}

// The API routes intentionally keep their existing JSON-shaped records.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MongoRow = Record<string, any>;
type Failure = { message: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Result = { data: any; error: Failure | null };
export type AmountTotal = { key: string | null; total: number; count: number };

const toFailure = (error: unknown): Failure => ({ message: error instanceof Error ? error.message : "Database operation failed" });

function withoutMongoId(doc: Document): MongoRow {
  const row = { ...doc };
  delete row._id;
  return row;
}

/** Small chainable query. Nothing runs until it is awaited; failures come back as `error`. */
export class MongoQuery implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private conditions: Filter<Document>[] = [];
  private payload: MongoRow | MongoRow[] = {};
  private projection: Record<string, 0 | 1> = { _id: 0 };
  private sortSpec: Record<string, 1 | -1> = {};
  private skipCount = 0;
  private limitCount = 0;
  private returnRows = false;
  private mode: "single" | "maybe" | null = null;

  constructor(private table: string) {}

  /** Fields to read ("a, b" or "*"). After insert/update/delete: return the affected rows. */
  select(fields = "*") {
    if (this.op !== "select") this.returnRows = true;
    else if (fields !== "*") for (const field of fields.split(",")) this.projection[field.trim()] = 1;
    return this;
  }
  insert(rows: MongoRow | MongoRow[]) { this.op = "insert"; this.payload = rows; return this; }
  update(row: MongoRow) { this.op = "update"; this.payload = row; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(row: MongoRow) { this.op = "upsert"; this.payload = row; return this; }

  eq(key: string, value: unknown) { return this.where({ [key]: { $eq: value } }); }
  gte(key: string, value: unknown) { return this.where({ [key]: { $gte: value } }); }
  lte(key: string, value: unknown) { return this.where({ [key]: { $lte: value } }); }
  in(key: string, values: unknown[]) { return this.where({ [key]: { $in: values } }); }
  /** Also matches rows where the field is empty or missing. */
  notIn(key: string, values: unknown[]) { return this.where({ [key]: { $nin: values } }); }
  /** Rows where any of the fields contains the text, ignoring upper/lower case. */
  search(fields: string[], text: string) {
    const contains = { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    return this.where({ $or: fields.map((field) => ({ [field]: contains })) });
  }

  order(key: string, options?: { ascending?: boolean }) { this.sortSpec[key] = options?.ascending === false ? -1 : 1; return this; }
  range(from: number, to: number) { this.skipCount = from; this.limitCount = to - from + 1; return this; }
  limit(n: number) { this.limitCount = n; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }

  /** Adds up `amount` inside the database, optionally per value of `groupBy`. */
  async sumAmounts(groupBy?: string): Promise<{ data: AmountTotal[]; error: Failure | null }> {
    try {
      const collection = await this.collection();
      const data = await collection.aggregate<AmountTotal>([
        { $match: this.filter() },
        {
          $group: {
            _id: groupBy ? `$${groupBy}` : null,
            total: { $sum: { $convert: { input: "$amount", to: "double", onError: 0, onNull: 0 } } },
            count: { $sum: 1 },
          },
        },
        { $project: { _id: 0, key: "$_id", total: 1, count: 1 } },
      ]).toArray();
      return { data, error: null };
    } catch (error) {
      return { data: [], error: toFailure(error) };
    }
  }

  then<A = Result, B = never>(resolve?: ((value: Result) => A | PromiseLike<A>) | null, reject?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return this.run().then(resolve, reject);
  }

  private where(condition: Filter<Document>) { this.conditions.push(condition); return this; }
  private filter(): Filter<Document> { return this.conditions.length ? { $and: this.conditions } : {}; }
  private async collection() { return (await getDb()).collection(COLLECTION_NAMES[this.table] ?? this.table); }

  private async run(): Promise<Result> {
    try {
      const rows = await this.execute(await this.collection());
      if (this.mode) {
        return { data: rows[0] ?? null, error: !rows.length && this.mode === "single" ? { message: "Row not found" } : null };
      }
      return { data: this.op === "select" || this.returnRows ? rows : null, error: null };
    } catch (error) {
      return { data: null, error: toFailure(error) };
    }
  }

  private async execute(collection: Collection): Promise<MongoRow[]> {
    const filter = this.filter();
    switch (this.op) {
      case "insert": {
        const values = [this.payload].flat().map((row) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }));
        await collection.insertMany(values);
        return values.map(withoutMongoId);
      }
      case "upsert":
        await collection.updateOne(this.payload as MongoRow, { $set: this.payload }, { upsert: true });
        return [];
      case "update": {
        const changes = { ...this.payload, updated_at: new Date().toISOString() };
        const before = this.returnRows ? await collection.find(filter).toArray() : [];
        await collection.updateMany(filter, { $set: changes });
        return before.map((doc) => ({ ...withoutMongoId(doc), ...changes }));
      }
      case "delete": {
        const before = this.returnRows ? await collection.find(filter).toArray() : [];
        await collection.deleteMany(filter);
        return before.map(withoutMongoId);
      }
      default:
        // skip(0) and limit(0) mean "no skip" and "no limit".
        return collection.find(filter, { projection: this.projection, sort: this.sortSpec, skip: this.skipCount, limit: this.limitCount }).toArray();
    }
  }
}

export function createDatabaseClient() {
  return { from: (table: string) => new MongoQuery(table) };
}

export async function recordAuditLog(params: { actorId: string; action: string; targetUserId?: string; details?: MongoRow }) {
  const db = await getDb();
  await db.collection("auditLogs").insertOne({
    id: crypto.randomUUID(),
    actor_id: params.actorId,
    action: params.action,
    target_user_id: params.targetUserId ?? null,
    details: params.details ?? {},
    created_at: new Date().toISOString(),
  });
}
