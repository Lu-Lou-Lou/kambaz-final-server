import { v4 as uuidv4 } from "uuid";
import type { Database } from "../http";
import { userFixtures } from "../Database/initialize";
import model from "./model";
import { hashPassword, verifyPassword } from "./passwords";

export type User = Database["users"][number] & { dob?: string };
export type PublicUser = Omit<User, "password">;
export type Credentials = Pick<User, "username" | "password">;
export type UserUpdates = Partial<Pick<User, "username" | "password" | "firstName" | "lastName" | "email" | "dob">>;

export function publicUser(user: User | PublicUser): PublicUser {
  const { password: _password, ...profile } = user as User;
  return profile;
}

export default function UsersDao(db: Database, persistent: boolean, production = false) {
  // Reject the fixture administrator by ID even if the account was renamed.
  const disabled = (user: PublicUser) => production && user._id === "999";
  const fixturePasswords = new Map(db.users.map((user) => [user._id, user.password]));
  const users: User[] = persistent ? [] : userFixtures(db);
  const findUserById = async (id: string) => {
    const user = persistent ? await model.findById(id).lean() : users.find((item) => item._id === id);
    return user && !disabled(user) ? publicUser(user) : undefined;
  };
  const findUserByUsername = async (username: string) =>
    persistent ? model.findOne({ username }).lean() : users.find((user) => user.username === username);

  const findUserByCredentials = async (username: string, password: string) => {
    const user = persistent
      ? await model.findOne({ username }).select("+password").lean()
      : users.find((item) => item.username === username);
    if (!user || disabled(user) || typeof user.password !== "string") return;
    if (production && fixturePasswords.get(user._id) === password) return;
    const { valid, legacy } = await verifyPassword(password, user.password);
    if (!valid) return;
    if (legacy) {
      const previous = user.password;
      const hashed = await hashPassword(password);
      if (persistent) {
        const result = await model.updateOne({ _id: user._id, password: previous }, { $set: { password: hashed } });
        if (!result.matchedCount) return;
      } else {
        if (user.password !== previous) return;
        user.password = hashed;
      }
    }
    return publicUser(user);
  };

  const createUser = async (credentials: Credentials, role: "STUDENT" | "FACULTY") => {
    const password = await hashPassword(credentials.password);
    if (!persistent && users.some((user) => user.username === credentials.username)) return;
    const user: User = {
      username: credentials.username, password, _id: uuidv4(),
      firstName: "", lastName: "", email: "", role, loginId: "",
      section: "", lastActivity: "", totalActivity: "",
    };
    if (persistent) await model.create(user);
    else users.push(user);
    return publicUser(user);
  };

  const updateUser = async (id: string, updates: UserUpdates) => {
    const changes = { ...updates };
    if (changes.password) changes.password = await hashPassword(changes.password);
    if (persistent) {
      if (!Object.keys(changes).length) return findUserById(id);
      const user = await model.findByIdAndUpdate(id, { $set: changes }, { returnDocument: "after" }).lean();
      return user ? publicUser(user) : undefined;
    }
    if (changes.username && users.some((user) => user._id !== id && user.username === changes.username)) return null;
    const user = users.find((item) => item._id === id);
    return user ? publicUser(Object.assign(user, changes)) : undefined;
  };

  return { findUserById, findUserByUsername, findUserByCredentials, createUser, updateUser };
}

export type UsersRepository = ReturnType<typeof UsersDao>;
