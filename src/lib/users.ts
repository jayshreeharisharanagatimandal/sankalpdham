import { hashPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/mongodb";

export type User = {
  id: string;
  mobile: string;
  username: string;
  contact_email: string;
  active: boolean;
  created_at: string;
  last_sign_in_at: string | null;
};

/** Never read password hashes unless signing someone in. */
const PUBLIC_FIELDS = { _id: 0, password_hash: 0 } as const;

async function usersCollection() {
  return (await getDb()).collection<User & { password_hash: string; updated_at: string }>("users");
}

export async function listUsers(): Promise<User[]> {
  return (await usersCollection()).find({}, { projection: PUBLIC_FIELDS }).toArray();
}

export async function findUser(id: string): Promise<User | null> {
  return (await usersCollection()).findOne({ id }, { projection: PUBLIC_FIELDS });
}

/** Returns the new user's id. Throws when the mobile number is already taken. */
export async function createUser({ mobile, password, username, email }: { mobile: string; password: string; username: string; email: string }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await (await usersCollection()).insertOne({
    id,
    mobile,
    password_hash: await hashPassword(password),
    username,
    contact_email: email,
    active: true,
    created_at: now,
    updated_at: now,
    last_sign_in_at: null,
  });
  return id;
}

export async function updateUser(id: string, changes: Partial<Pick<User, "active" | "username">>) {
  await (await usersCollection()).updateOne({ id }, { $set: { ...changes, updated_at: new Date().toISOString() } });
}

export async function deleteUser(id: string) {
  const db = await getDb();
  await db.collection("users").deleteOne({ id });
  await db.collection("userRoles").deleteMany({ user_id: id });
  await db.collection("sessions").deleteMany({ user_id: id });
}
