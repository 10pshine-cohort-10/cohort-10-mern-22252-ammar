import { Types } from "mongoose";

export interface AuthenticatedUserDoc {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  role?: string;
  avatarUrl?: string;
  status?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUserDoc;
    }
  }
}

export {};
