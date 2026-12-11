import { expect } from "chai";
import request from "supertest";
import { app } from "../src/app.js";

describe("Authentication Routes Validation", () => {
  describe("POST /api/v1/auth/signup", () => {
    it("should return 400 when name is missing", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({ email: "test@example.com", password: "password123" });

      expect(res.status).to.equal(400);
      expect(res.body.success).to.be.false;
      expect(res.body.message).to.be.a("string");
    });

    it("should return 400 when email format is invalid", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({ name: "Test User", email: "invalid-email", password: "password123" });

      expect(res.status).to.equal(400);
      expect(res.body.success).to.be.false;
    });

    it("should return 400 when password is shorter than 6 characters", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({ name: "Test User", email: "test@example.com", password: "123" });

      expect(res.status).to.equal(400);
      expect(res.body.success).to.be.false;
    });
  });

  describe("POST /api/v1/auth/login", () => {
    it("should return 400 when email is missing", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ password: "password123" });

      expect(res.status).to.equal(400);
      expect(res.body.success).to.be.false;
    });

    it("should return 400 when password is missing", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@example.com" });

      expect(res.status).to.equal(400);
      expect(res.body.success).to.be.false;
    });
  });

  describe("GET /api/v1/auth/me", () => {
    it("should return 401 when no token is provided", async () => {
      const res = await request(app).get("/api/v1/auth/me");
      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal("Authentication token is required");
    });

    it("should return 401 when an invalid JWT token is supplied", async () => {
      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", "Bearer invalid.token.value");

      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal("Invalid or expired token");
    });
  });
});
