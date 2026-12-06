import session, { type SessionData } from "express-session";
import mongoose from "mongoose";

const schema = new mongoose.Schema({
  _id: String,
  data: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { collection: "sessions", versionKey: false, autoIndex: false, autoCreate: false });

const model = mongoose.model("KambazSession", schema);
const defaultTtlMs = 24 * 60 * 60 * 1000;
const expiry = (data: SessionData) => data.cookie.expires ?? new Date(Date.now() + defaultTtlMs);

type Callback = (error?: unknown) => void;

export default class MongoSessionStore extends session.Store {
  static async initialize() {
    await model.createIndexes();
  }

  get(id: string, callback: (error: unknown, data?: SessionData | null) => void) {
    void model.findOne({ _id: id, expiresAt: { $gt: new Date() } }).lean().exec()
      .then((record) => record ? JSON.parse(record.data) as SessionData : null)
      .then((data) => callback(null, data), callback);
  }

  set(id: string, data: SessionData, callback: Callback = () => {}) {
    void model.updateOne({ _id: id }, {
      $set: { data: JSON.stringify(data), expiresAt: expiry(data) },
    }, { upsert: true }).exec().then(() => callback(), callback);
  }

  destroy(id: string, callback: Callback = () => {}) {
    void model.deleteOne({ _id: id }).exec().then(() => callback(), callback);
  }

  touch(id: string, data: SessionData, callback: Callback = () => {}) {
    void model.updateOne({ _id: id }, { $set: { expiresAt: expiry(data) } })
      .exec().then(() => callback(), callback);
  }
}
