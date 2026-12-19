import { expect } from "chai";
import request from "supertest";
import { app } from "../src/app.js";
import { User } from "../src/models/User.js";

describe("Authentication Routes Validation", () => {
  describe("POST /api/v1/auth/signup", () => {
    it("should return 400 when name is missing", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app)
          .post("/api/v1/auth/signup")
          .send({ email: "test@example.com", password: "password123" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.be.a("string");
      } catch (error) {
        throw error;
      }
    });

    it("should return 400 when email format is invalid", /** @returns {Promise<void>} */ async () => {
      const originalFindOne = User.findOne;
      let databaseQueried = false;

      try {
        User.findOne = () => {
          databaseQueried = true;
          throw new Error("Invalid email should be rejected before database access");
        };

        const res = await request(app)
          .post("/api/v1/auth/signup")
          .send({ name: "Test User", email: "invalid-email", password: "ValidPass123!" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.equal("Please provide a valid email address");
        expect(databaseQueried).to.be.false;
      } catch (error) {
        throw error;
      } finally {
        User.findOne = originalFindOne;
      }
    });

    it("should return 400 when email is not a string", /** @returns {Promise<void>} */ async () => {
      const originalFindOne = User.findOne;
      let databaseQueried = false;

      try {
        User.findOne = () => {
          databaseQueried = true;
          throw new Error("Invalid email should be rejected before database access");
        };

        const res = await request(app)
          .post("/api/v1/auth/signup")
          .send({ name: "Test User", email: 123, password: "ValidPass123!" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.equal("Please provide a valid email address");
        expect(databaseQueried).to.be.false;
      } catch (error) {
        throw error;
      } finally {
        User.findOne = originalFindOne;
      }
    });

    it("should reject a password below the 8-character minimum", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app)
          .post("/api/v1/auth/signup")
          .send({ name: "Test User", email: "test@example.com", password: "Pass1!" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.equal(
          "Password must be at least 8 characters long and include uppercase, lowercase, number, and special character"
        );
      } catch (error) {
        throw error;
      }
    });
  });

  describe("POST /api/v1/auth/login", () => {
    it("should return 400 when email is missing", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app)
          .post("/api/v1/auth/login")
          .send({ password: "password123" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
      } catch (error) {
        throw error;
      }
    });

    it("should return 400 when password is missing", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app)
          .post("/api/v1/auth/login")
          .send({ email: "test@example.com" });

        expect(res.status).to.equal(400);
        expect(res.body.success).to.be.false;
      } catch (error) {
        throw error;
      }
    });
  });

  describe("GET /api/v1/auth/me", () => {
    it("should return 401 when no token is provided", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app).get("/api/v1/auth/me");
        expect(res.status).to.equal(401);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.equal("Authentication token is required");
      } catch (error) {
        throw error;
      }
    });

    it("should return 401 when an invalid JWT token is supplied", /** @returns {Promise<void>} */ async () => {
      try {
        const res = await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", "Bearer invalid.token.value");

        expect(res.status).to.equal(401);
        expect(res.body.success).to.be.false;
        expect(res.body.message).to.equal("Invalid or expired token");
      } catch (error) {
        throw error;
      }
    });
  });
});