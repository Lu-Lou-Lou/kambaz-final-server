import "express-session";
import type { PublicUser } from "./Users/dao";

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      currentUser?: PublicUser;
    }
  }
}
